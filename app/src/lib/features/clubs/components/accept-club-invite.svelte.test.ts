/**
 * The club invite page's card (frontend#518). The organizer's tests have the rules both cards share,
 * so these have what is the club's own. Made-up clubs, addresses and keys only.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { session } from '#lib/features/auth/index.js';
import { myCode } from '#lib/features/players/index.js';
import * as services from '../services.js';
import type { ClubProfile } from '../services.js';
import AcceptClubInvite from './accept-club-invite.svelte';
import { OSIER, TARNWICK, conflict, deferred, notFound, offline } from './clubs-testing.js';

vi.mock('$app/navigation', () => ({
	goto: vi.fn(async () => {}),
	invalidateAll: vi.fn(),
	afterNavigate: vi.fn()
}));
const { refreshSession } = vi.hoisted(() => ({ refreshSession: vi.fn() }));
vi.mock('#lib/features/auth/services.js', async (importOriginal) => ({
	...(await importOriginal<Record<string, unknown>>()),
	refreshSession
}));
vi.mock('../services.js', async (importOriginal) => ({
	...(await importOriginal<typeof import('../services.js')>()),
	acceptClubInvite: vi.fn(),
	readClubs: vi.fn()
}));
const accept = vi.mocked(services.acceptClubInvite);
const clubs = vi.mocked(services.readClubs);

const KEY = 'made-up_key'.padEnd(43, '0');
const EMAIL = 'someone@example.com';
const REFUSED = "This invite can't be accepted.";

beforeEach(() => {
	vi.resetAllMocks();
	refreshSession.mockResolvedValue({ status: 'signed_in', email: EMAIL });
	clubs.mockResolvedValue([OSIER]);
	session.apply({ status: 'signed_in', email: EMAIL });
	session.clubs = [OSIER];
	session.mfaEnrolled = true;
	myCode.status = 'ready';
});
afterEach(() => {
	myCode.reset();
	session.reset();
});

const open = () => render(AcceptClubInvite, { inviteKey: KEY });
type Screen = Awaited<ReturnType<typeof open>>;
const button = (screen: Screen) => screen.getByRole('button', { name: 'Accept invite' });
const press = (screen: Screen) => (button(screen).element() as HTMLElement).click();
const text = (screen: Screen) => screen.container.textContent?.replace(/\s+/g, ' ') ?? '';

it('says what accepting does, and sends nothing by itself', async () => {
	const screen = await open();
	await expect
		.element(screen.getByRole('heading', { level: 1, name: 'Club invite' }))
		.toBeVisible();
	expect(text(screen)).toContain(
		'If you accept, you become an admin of the club on OPEN. You can then edit it, manage its admins and choose which organizers can use its name.'
	);
	expect(text(screen)).toContain(`Signed in as ${EMAIL}`);
	expect(text(screen)).not.toMatch(/organizer invite|join the organizer/i);
	await new Promise((resolve) => setTimeout(resolve, 50));
	expect(accept).not.toHaveBeenCalled();
	expect(screen.container.innerHTML).not.toContain(KEY);
});

describe('accepting', () => {
	it('sends it once, with the clubs known before, and leads to the club', async () => {
		const { promise, resolve } = deferred<ClubProfile>();
		accept.mockReturnValue(promise);
		const screen = await open();
		press(screen);
		press(screen);
		await vi.waitFor(() =>
			expect(accept.mock.calls).toEqual([[KEY, [OSIER.club], { retry: false }]])
		);
		resolve(TARNWICK);
		const title = `You are now an admin of ${TARNWICK.name}.`;
		await vi.waitFor(() => expect(document.activeElement?.textContent).toContain(title));
		await expect
			.element(screen.getByRole('link', { name: 'Go to the club' }))
			.toHaveAttribute('href', `/clubs/${TARNWICK.club}/manage`);
		expect(text(screen)).not.toContain('two-factor');
	});

	it('says to set up two-factor when the account has none', async () => {
		session.mfaEnrolled = false;
		accept.mockResolvedValue(TARNWICK);
		const screen = await open();
		press(screen);
		await expect
			.element(
				screen.getByText(`You need two-factor sign-in to manage ${TARNWICK.name}.`, {
					exact: false
				})
			)
			.toBeVisible();
		await expect
			.element(screen.getByRole('link', { name: 'Set up two-factor' }))
			.toHaveAttribute('href', '/profile/two-factor');
	});

	it('says that they are an admin already, and leads to Organize', async () => {
		accept.mockRejectedValue(conflict('already_admin'));
		const screen = await open();
		press(screen);
		await expect
			.element(screen.getByText('You are an admin of this club already.', { exact: true }))
			.toBeVisible();
		await expect
			.element(screen.getByRole('link', { name: 'Go to Organize' }))
			.toHaveAttribute('href', '/organizer');
	});

	it('keeps what it knew after a try with no clear answer', async () => {
		accept.mockRejectedValueOnce(offline()).mockResolvedValueOnce(TARNWICK);
		const screen = await open();
		press(screen);
		await expect.element(screen.getByText("Can't reach OPEN.")).toBeVisible();
		clubs.mockResolvedValue([OSIER, TARNWICK]);
		press(screen);
		await expect.element(screen.getByRole('link', { name: 'Go to the club' })).toBeVisible();
		expect(accept.mock.calls[1]).toEqual([KEY, [OSIER.club], { retry: true }]);
		expect(clubs).toHaveBeenCalledOnce();
	});
});

it('gives one text for every refusal, and never shows the key', async () => {
	accept.mockRejectedValue(notFound());
	const screen = await open();
	press(screen);
	await expect.element(screen.getByText(REFUSED, { exact: true })).toBeVisible();
	expect(text(screen)).toContain(
		'It works once, for 7 days, and only for the address it was sent to.'
	);
	expect(text(screen)).toContain('If that is done, ask the club for a new invite.');
	expect(text(screen)).not.toContain('ask the organizer');
	expect(screen.container.innerHTML).not.toContain(KEY);
});
