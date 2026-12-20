/**
 * The listing dialog is about the organizer as the backend has it on the press (frontend#512).
 * Another admin can have listed, renamed or unlisted it since the app read the memberships, and a
 * consent must be to the name that becomes public. Made-up organizers only.
 */
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { toast } from 'svelte-sonner';
import { session, type OrganizerMembership } from '#lib/features/auth/index.js';
import * as services from '../services.js';
import YourOrganizers from './your-organizers.svelte';

vi.mock('svelte-sonner', () => ({ toast: vi.fn() }));
vi.mock('$app/navigation', () => ({
	goto: vi.fn(async () => {}),
	invalidateAll: vi.fn(async () => {}),
	afterNavigate: vi.fn()
}));
const { refreshSession, fresh } = vi.hoisted(() => ({ refreshSession: vi.fn(), fresh: vi.fn() }));
vi.mock('#lib/features/auth/services.js', async (importOriginal) => ({
	...(await importOriginal<Record<string, unknown>>()),
	refreshSession
}));
vi.mock('../services.js', async (importOriginal) => ({
	...(await importOriginal<typeof import('../services.js')>()),
	setOrganizerListing: vi.fn(),
	// What the backend has now, which the app then shows.
	freshMembership: fresh
}));
const setListing = vi.mocked(services.setOrganizerListing);

const EMAIL = 'admin@example.com';
const MEMBERSHIP: OrganizerMembership = {
	organizer: 'G-TEST-0002',
	name: 'Fenwick Ladder',
	role: 'admin',
	verified: true,
	verification_requested: false,
	in_trial: false,
	listed: false,
	trial: null
};

/** Another admin changed the organizer: this is what a read gives, and the app takes it. */
function backendHas(change: Partial<OrganizerMembership> | null) {
	fresh.mockImplementation(async () => {
		const now = change && { ...MEMBERSHIP, ...change };
		session.organizers = now ? [now] : [];
		return now;
	});
}

beforeEach(() => {
	refreshSession.mockResolvedValue({ status: 'signed_in', email: EMAIL });
	setListing.mockResolvedValue(undefined);
	backendHas({});
	session.apply({ status: 'signed_in', email: EMAIL });
	session.organizers = [MEMBERSHIP];
	session.mfaEnrolled = true;
});
afterEach(() => {
	vi.resetAllMocks();
	session.reset();
});

const NOT_ALLOWED =
	"You can't change the listing of Fenwick Ladder right now. You may not be an admin any more. If you became one lately, you may have to wait.";

type Screen = Awaited<ReturnType<typeof render>>;
const dialog = (screen: Screen) => screen.getByRole('dialog');
const listButton = (screen: Screen) =>
	screen.getByRole('button', { name: 'List on openpb.org, Fenwick Ladder' });
const takeOff = (screen: Screen) =>
	screen.getByRole('button', { name: 'Take off openpb.org, Fenwick Ladder' });
const press = (button: ReturnType<typeof listButton>) => (button.element() as HTMLElement).click();
const pause = () => new Promise((resolve) => setTimeout(resolve, 100));
/** A read that waits until the test lets it answer. */
function heldRead(now: OrganizerMembership = MEMBERSHIP) {
	let answer!: () => void;
	fresh.mockReturnValue(new Promise((resolve) => (answer = () => resolve(now))));
	return () => answer();
}

async function pressed() {
	const screen = await render(YourOrganizers);
	await listButton(screen).click();
	return screen;
}

it('asks about the organizer as it is now: another admin listed it and gave it a new name', async () => {
	backendHas({ listed: true, name: 'Fenwick Open Play' });
	const screen = await pressed();
	await expect
		.element(dialog(screen))
		.toHaveAccessibleName('Take Fenwick Open Play off openpb.org?');
	expect(fresh).toHaveBeenCalledExactlyOnceWith('G-TEST-0002');
	await dialog(screen).getByRole('button', { name: 'Take off', exact: true }).click();
	await vi.waitFor(() => expect(setListing.mock.calls).toEqual([['G-TEST-0002', false]]));
});

it('asks for consent to the new name and never the old one', async () => {
	backendHas({ name: 'Marit Holloway' });
	const screen = await pressed();
	await expect.element(dialog(screen)).toHaveAccessibleName('List Marit Holloway on openpb.org?');
	await expect
		.element(dialog(screen))
		.toHaveAccessibleDescription(expect.stringContaining('see the name Marit Holloway'));
});

it('is busy while it reads, and ignores more presses', async () => {
	const answer = heldRead();
	const screen = await pressed();
	await expect.element(listButton(screen)).toHaveAttribute('aria-busy', 'true');
	await expect.element(listButton(screen)).toHaveAttribute('aria-disabled', 'true');
	press(listButton(screen));
	press(listButton(screen));
	await pause();
	expect(fresh).toHaveBeenCalledOnce();
	expect(dialog(screen).elements()).toHaveLength(0);
	answer();
	await expect.element(dialog(screen)).toBeVisible();
	await dialog(screen).getByRole('button', { name: 'Cancel' }).click();
	await expect.element(listButton(screen)).toHaveFocus();
	await expect.element(listButton(screen)).toHaveAttribute('aria-busy', 'false');
});

it.each([
	['the account check', () => refreshSession.mockRejectedValue(new TypeError('made-up'))],
	['the read', () => fresh.mockRejectedValue(new TypeError('made-up'))]
])('opens with what the app knows when %s fails', async (_, fail) => {
	fail();
	const screen = await pressed();
	await expect.element(dialog(screen)).toHaveAccessibleName('List Fenwick Ladder on openpb.org?');
	// A later press works too, so the check is over.
	await dialog(screen).getByRole('button', { name: 'Cancel' }).click();
	await expect.element(listButton(screen)).toHaveAttribute('aria-busy', 'false');
});

it('reads nothing and opens nothing for another account', async () => {
	refreshSession.mockResolvedValue({ status: 'signed_in', email: 'second@example.com' });
	const screen = await pressed();
	await pause();
	expect(fresh).not.toHaveBeenCalled();
	expect(dialog(screen).elements()).toHaveLength(0);
	expect(toast).not.toHaveBeenCalled();
});

it('opens nothing for an account that signed in here during the read', async () => {
	const answer = heldRead();
	const screen = await pressed();
	await vi.waitFor(() => expect(fresh).toHaveBeenCalled());
	session.apply({ status: 'signed_in', email: 'second@example.com' });
	session.organizers = [{ ...MEMBERSHIP, organizer: 'G-TEST-0003', name: 'Saltmarsh Open Play' }];
	refreshSession.mockResolvedValue({ status: 'signed_in', email: 'second@example.com' });
	answer();
	await pause();
	expect(dialog(screen).elements()).toHaveLength(0);
	expect(toast).not.toHaveBeenCalled();
	// The new account's own button works at once.
	const own = { ...MEMBERSHIP, organizer: 'G-TEST-0003', name: 'Saltmarsh Open Play' };
	fresh.mockResolvedValue(own);
	await screen.getByRole('button', { name: 'List on openpb.org, Saltmarsh Open Play' }).click();
	await expect
		.element(dialog(screen))
		.toHaveAccessibleName('List Saltmarsh Open Play on openpb.org?');
});

it('does not open over Rename, which the admin opened meanwhile', async () => {
	const answer = heldRead();
	const screen = await pressed();
	await vi.waitFor(() => expect(fresh).toHaveBeenCalled());
	await screen.getByRole('button', { name: 'Rename Fenwick Ladder' }).click();
	await expect.element(dialog(screen)).toHaveAccessibleName('Rename this organizer');
	answer();
	await pause();
	expect(dialog(screen).elements()).toHaveLength(1);
	await expect.element(dialog(screen)).toHaveAccessibleName('Rename this organizer');
	await dialog(screen).getByRole('button', { name: 'Close' }).click();
	await expect.element(screen.getByRole('button', { name: 'Rename Fenwick Ladder' })).toHaveFocus();
});

it.each([
	['it is no member any more', null, NOT_ALLOWED],
	['it is no admin any more', { role: 'match_manager' as const }, NOT_ALLOWED],
	[
		'OPEN does not verify it any more',
		{ verified: false },
		'OPEN must verify Fenwick Ladder before it can be listed.'
	]
])('opens nothing and says why when %s, and focus is not lost', async (_, change, text) => {
	backendHas(change);
	const screen = await pressed();
	await vi.waitFor(() => expect(toast).toHaveBeenCalledExactlyOnceWith(text));
	expect(dialog(screen).elements()).toHaveLength(0);
	expect(listButton(screen).elements()).toHaveLength(0);
	expect(takeOff(screen).elements()).toHaveLength(0);
	await vi.waitFor(() => expect(document.activeElement).not.toBe(document.body));
});
