/** The invite page's card (frontend#517). Made-up organizers, players, addresses and keys only. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { goto } from '$app/navigation';
import { AGREEMENTS_REQUIRED_MESSAGE, AppError, type AppErrorFields } from '#lib/api/index.js';
import { session, type OrganizerMembership } from '#lib/features/auth/index.js';
import { myCode } from '#lib/features/players/index.js';
import * as services from '../services.js';
import { AccountChanged } from '../services.js';
import AcceptInvite from './accept-invite.svelte';

vi.mock('$app/navigation', () => ({
	goto: vi.fn(async () => {}),
	invalidateAll: vi.fn(),
	afterNavigate: vi.fn()
}));
const { logout, refreshSession } = vi.hoisted(() => ({
	logout: vi.fn<() => Promise<void>>(),
	refreshSession: vi.fn()
}));
vi.mock('#lib/features/auth/services.js', async (importOriginal) => ({
	...(await importOriginal<Record<string, unknown>>()),
	logout,
	refreshSession
}));
// The services have their own tests against the mock API. Here they are stand-ins.
vi.mock('../services.js', async (importOriginal) => ({
	...(await importOriginal<typeof import('../services.js')>()),
	acceptInvite: vi.fn(),
	readMemberships: vi.fn()
}));
const accept = vi.mocked(services.acceptInvite);
const memberships = vi.mocked(services.readMemberships);

const KEY = 'made-up_key'.padEnd(43, '0');
const EMAIL = 'a-very-long-address-without-a-break@example.com';
const ORG = 'Brackenmoor Ladder';
const JOINED: OrganizerMembership = {
	organizer: 'G-TEST-0001',
	name: ORG,
	role: 'match_manager',
	verified: true,
	verification_requested: false,
	in_trial: false,
	trial: null
};
const OTHER = { ...JOINED, organizer: 'G-TEST-0002', name: 'Saltmarsh Open Play' };

const REFUSED = "This invite can't be accepted.";
const WAIT = `You wait for a while before you can record matches that count, and you can't do anything for ${ORG} until then. OPEN sets the time.`;
const TWO_FACTOR = `You need two-factor sign-in to do anything for ${ORG}.`;

const error = (fields: Partial<AppErrorFields>) =>
	new AppError({
		kind: 'server',
		status: 500,
		code: 'x',
		message: 'Something went wrong on our side.',
		fields: {},
		...fields
	});
const notFound = () => error({ kind: 'not_found', status: 404, code: 'not_found', message: 'x' });

type Screen = Awaited<ReturnType<typeof render>>;
const button = (screen: Screen) => screen.getByRole('button', { name: 'Accept invite' });
const signOut = (screen: Screen) => screen.getByRole('button', { name: 'Sign out', exact: true });
const press = (locator: ReturnType<typeof button>) => (locator.element() as HTMLElement).click();
const text = (screen: Screen) => screen.container.textContent?.replace(/\s+/g, ' ') ?? '';
const open = () => render(AcceptInvite, { inviteKey: KEY });
const pause = () => new Promise((resolve) => setTimeout(resolve, 50));

beforeEach(() => {
	vi.resetAllMocks();
	vi.mocked(goto).mockResolvedValue(undefined);
	logout.mockImplementation(async () => session.apply({ status: 'signed_out' }));
	refreshSession.mockResolvedValue({ status: 'signed_in', email: EMAIL });
	memberships.mockResolvedValue([OTHER]);
	vi.spyOn(myCode, 'load').mockResolvedValue();
	session.apply({ status: 'signed_in', email: EMAIL });
	session.organizers = [OTHER];
	session.mfaEnrolled = true;
	myCode.status = 'ready';
});
afterEach(() => {
	vi.restoreAllMocks();
	myCode.reset();
	session.reset();
});

describe('before the press', () => {
	it('shows the address block as three rows: the address, the note, the way out', async () => {
		const screen = await open();
		const row = screen.container.querySelector('strong')?.closest('div.grid');
		expect(row?.className).toBe('grid gap-2');
		const rows = [...(row?.children ?? [])];
		expect(rows.map((r) => r.tagName)).toEqual(['P', 'P', 'DIV']);
		expect(rows[0]?.textContent?.replace(/\s+/g, ' ').trim()).toBe(`Signed in as ${EMAIL}`);
		expect(rows[1]?.className).toBe('text-muted');
		expect(rows[2]?.textContent).toContain('Not you?');
	});

	it('says what accepting does and for which address, and sends nothing', async () => {
		const screen = await open();
		await expect
			.element(screen.getByRole('heading', { level: 1, name: 'Organizer invite' }))
			.toBeVisible();
		await expect.element(button(screen)).toBeVisible();
		expect(text(screen)).toContain(
			'If you accept, you join the organizer on OPEN, in the role the email names. You may have to wait before you can do anything for it.'
		);
		expect(text(screen)).toContain(`Signed in as ${EMAIL}`);
		expect(text(screen)).toContain('The invite must have been sent to this address.');
		await expect.element(screen.getByText('Not you?', { exact: true })).toBeVisible();
		await pause();
		expect(accept).not.toHaveBeenCalled();
		expect(text(screen)).not.toContain(KEY);
	});
});

describe('accepting', () => {
	it('sends it once, with the organizers known before, and says what comes next', async () => {
		let answer!: (joined: OrganizerMembership) => void;
		accept.mockReturnValue(new Promise((resolve) => (answer = resolve)));
		const screen = await open();
		press(button(screen));
		press(button(screen));
		await expect.element(button(screen)).toHaveAttribute('aria-busy', 'true');
		// Signing out must not cut across it.
		await expect.element(signOut(screen)).toHaveAttribute('aria-disabled', 'true');
		await vi.waitFor(() =>
			expect(accept.mock.calls).toEqual([[KEY, [OTHER.organizer], { retry: false }]])
		);
		answer(JOINED);
		const title = `You are now a match manager of ${ORG}.`;
		await expect.element(screen.getByText(title, { exact: true })).toBeVisible();
		await vi.waitFor(() => expect(document.activeElement?.textContent).toContain(title));
		expect(text(screen)).toContain(WAIT);
		expect(text(screen)).not.toContain('trial');
		expect(text(screen)).not.toContain(TWO_FACTOR);
		expect(screen.getByRole('button').elements()).toHaveLength(0);
		await expect
			.element(screen.getByRole('link', { name: 'Go to Organize' }))
			.toHaveAttribute('href', '/organizer');
	});

	it('names the admin role, and an organizer that is not verified', async () => {
		accept.mockResolvedValue({ ...JOINED, role: 'admin', verified: false });
		const screen = await open();
		press(button(screen));
		await expect
			.element(screen.getByText(`You are now an admin of ${ORG}.`, { exact: true }))
			.toBeVisible();
		expect(text(screen)).toContain(
			`OPEN hasn't verified ${ORG} yet. Adding Events and uploading results files start once it does.`
		);
		expect(text(screen)).toContain(
			'Every new organizer starts with a trial. Settling disputes, and adding, correcting or voiding a match one by one, start after it, for matches recorded after it.'
		);
		expect(text(screen)).not.toContain(WAIT);
	});

	it('says what waits for the end of the trial, after the wait', async () => {
		accept.mockResolvedValue({
			...JOINED,
			in_trial: true,
			trial: { confirmed_matches: 3, matches_required: 25, earliest_end: '2027-01-10' }
		});
		const screen = await open();
		press(button(screen));
		await expect.element(screen.getByRole('link', { name: 'Go to Organize' })).toBeVisible();
		expect(text(screen)).toContain(
			`You wait for a while before you can do anything for ${ORG}. OPEN sets the time.`
		);
		expect(text(screen)).toContain(
			`${ORG} is in its trial. Until it ends, members can add Events and upload results files, but can't settle disputes for it, or add, correct or void a match one by one. Once it ends, they can, for matches recorded after it.During the trial, a match counts once a player on each team confirms it, or an OPEN moderator releases it.`
		);
	});

	it('says to set up two-factor when the account has none', async () => {
		session.mfaEnrolled = false;
		accept.mockResolvedValue(JOINED);
		const screen = await open();
		press(button(screen));
		await expect.element(screen.getByText(TWO_FACTOR, { exact: false })).toBeVisible();
		await expect
			.element(screen.getByRole('link', { name: 'Set up two-factor' }))
			.toHaveAttribute('href', '/profile/two-factor');
	});

	it('says that they are a member already', async () => {
		accept.mockRejectedValue(error({ kind: 'conflict', status: 409, code: 'already_member' }));
		const screen = await open();
		press(button(screen));
		const title = 'You are a member of this organizer already.';
		await expect.element(screen.getByText(title, { exact: true })).toBeVisible();
		await vi.waitFor(() => expect(document.activeElement?.textContent).toContain(title));
		await expect.element(screen.getByRole('link', { name: 'Go to Organize' })).toBeVisible();
		expect(screen.getByRole('button').elements()).toHaveLength(0);
	});
});

describe('before the invite is sent', () => {
	it('asks who is signed in, then reads the memberships, whatever the app knew', async () => {
		session.organizers = [];
		const order: string[] = [];
		refreshSession.mockImplementation(async () => {
			order.push('session');
			return { status: 'signed_in', email: EMAIL };
		});
		memberships.mockImplementation(async () => {
			order.push('memberships');
			return [OTHER];
		});
		accept.mockImplementation(async () => {
			order.push('accept');
			return JOINED;
		});
		const screen = await open();
		press(button(screen));
		await vi.waitFor(() => expect(order).toEqual(['session', 'memberships', 'accept']));
		expect(accept.mock.calls).toEqual([[KEY, [OTHER.organizer], { retry: false }]]);
	});

	it.each([
		['who is signed in', refreshSession],
		['the memberships', memberships]
	])('sends nothing when it can not read %s, and says why', async (_, read) => {
		read.mockRejectedValueOnce(error({ kind: 'network', status: null, message: 'No answer.' }));
		accept.mockResolvedValue(JOINED);
		const screen = await open();
		press(button(screen));
		await expect.element(screen.getByText('No answer.')).toBeVisible();
		expect(accept).not.toHaveBeenCalled();
		press(button(screen));
		// Nothing went out the first time, so this is a first try.
		await vi.waitFor(() =>
			expect(accept.mock.calls).toEqual([[KEY, [OTHER.organizer], { retry: false }]])
		);
	});

	it('reads the memberships again after a clear refusal', async () => {
		accept.mockRejectedValueOnce(notFound()).mockResolvedValueOnce(JOINED);
		const screen = await open();
		press(button(screen));
		await expect.element(screen.getByText(REFUSED, { exact: true })).toBeVisible();
		memberships.mockResolvedValue([]);
		press(button(screen));
		await vi.waitFor(() => expect(accept).toHaveBeenCalledTimes(2));
		expect(accept.mock.calls[1]).toEqual([KEY, [], { retry: false }]);
	});

	it('keeps what it knew after a try with no clear answer, and a refusal after that', async () => {
		accept
			.mockRejectedValueOnce(error({ kind: 'network', status: null, message: 'No answer.' }))
			.mockRejectedValueOnce(notFound())
			.mockResolvedValueOnce(JOINED);
		const screen = await open();
		press(button(screen));
		await expect.element(screen.getByText('No answer.')).toBeVisible();
		memberships.mockResolvedValue([JOINED, OTHER]);
		press(button(screen));
		await expect.element(screen.getByText(REFUSED, { exact: true })).toBeVisible();
		press(button(screen));
		await vi.waitFor(() => expect(accept).toHaveBeenCalledTimes(3));
		const again = [KEY, [OTHER.organizer], { retry: true }];
		expect(accept.mock.calls.slice(1)).toEqual([again, again]);
		expect(memberships).toHaveBeenCalledOnce();
	});
});

describe('a refusal', () => {
	it('gives one text with every cause, and the invite can be tried again', async () => {
		accept.mockRejectedValue(notFound());
		const screen = await open();
		press(button(screen));
		await expect.element(screen.getByText(REFUSED, { exact: true })).toBeVisible();
		for (const part of [
			'It works once, for 7 days, and only for the address it was sent to.',
			'Sign in with that address, and verify it if you have not.',
			'ask the organizer for a new invite'
		]) {
			expect(text(screen)).toContain(part);
		}
		expect(screen.getByRole('link', { name: 'Finish your player details' }).elements()).toEqual([]);
		await expect.element(button(screen)).toHaveAttribute('aria-disabled', 'false');
		await expect.element(signOut(screen)).toBeVisible();
	});

	it.each(['needs-details', 'confirm-details'] as const)(
		'points to Home when the account has no player (%s)',
		async (status) => {
			myCode.status = status;
			accept.mockRejectedValue(notFound());
			const screen = await open();
			press(button(screen));
			await expect
				.element(screen.getByRole('link', { name: 'Finish your player details' }))
				.toHaveAttribute('href', '/');
		}
	);

	it('asks whether the account has a player when that is not known', async () => {
		myCode.status = 'idle';
		accept.mockRejectedValue(notFound());
		const screen = await open();
		press(button(screen));
		await expect.element(screen.getByText(REFUSED, { exact: true })).toBeVisible();
		expect(myCode.load).toHaveBeenCalledOnce();
	});

	it.each([
		[
			'a lost connection',
			{ kind: 'network', status: null, message: "Can't reach it." },
			"Can't reach it."
		],
		['a failure', {}, 'Something went wrong on our side.'],
		[
			'too many tries',
			{ kind: 'throttled', status: 429, retryAfter: 60 },
			'Too many requests. Try again in a minute.'
		],
		[
			'the agreements hold',
			{
				kind: 'forbidden',
				status: 403,
				code: 'agreements_required',
				message: AGREEMENTS_REQUIRED_MESSAGE
			},
			AGREEMENTS_REQUIRED_MESSAGE
		]
	] as [string, Partial<AppErrorFields>, string][])(
		'says so after %s, and never tries again by itself',
		async (_, fields, message) => {
			accept.mockRejectedValue(error(fields));
			const screen = await open();
			press(button(screen));
			await expect.element(screen.getByText(message)).toBeVisible();
			expect(screen.getByText(REFUSED).elements()).toHaveLength(0);
			await pause();
			expect(accept).toHaveBeenCalledOnce();
			await expect.element(button(screen)).toHaveAttribute('aria-disabled', 'false');
		}
	);

	it('never shows the key', async () => {
		accept.mockRejectedValue(notFound());
		const screen = await open();
		press(button(screen));
		await expect.element(screen.getByText(REFUSED, { exact: true })).toBeVisible();
		expect(screen.container.innerHTML).not.toContain(KEY);
	});
});

describe('another account', () => {
	it('is not told what the first one did', async () => {
		let fail!: (reason: unknown) => void;
		accept.mockReturnValue(new Promise((_, no) => (fail = no)));
		const screen = await open();
		press(button(screen));
		fail(new AccountChanged());
		await pause();
		expect(text(screen)).not.toContain(REFUSED);
		expect(screen.getByRole('alert').elements()).toHaveLength(0);
	});

	it('gets nothing accepted by a press while the first one signs out', async () => {
		const screen = await open();
		session.beginSignOut();
		press(button(screen));
		await vi.waitFor(() => expect(refreshSession).toHaveBeenCalled());
		await expect.element(button(screen)).toHaveAttribute('aria-busy', 'false');
		expect(accept).not.toHaveBeenCalled();
		session.endSignOut();
	});

	it('gets the same invite after Sign out, in place of this page', async () => {
		const screen = await open();
		press(signOut(screen));
		await vi.waitFor(() =>
			expect(vi.mocked(goto).mock.calls).toEqual([
				[
					`/account/login?next=${encodeURIComponent(`/organizer/invites/${KEY}`)}`,
					expect.objectContaining({ replaceState: true })
				]
			])
		);
		expect(accept).not.toHaveBeenCalled();
	});
});
