/**
 * What a new member waits for (frontend#517). The invite page can't know how far the organizer is, so
 * it must not say that a member can act at once. In the trial a match counts only once a player on
 * each team confirms it, or an OPEN moderator releases it, so the end of a member's wait must not
 * read as the moment matches count. And a match recorded during the trial stays out of the
 * organizer's hands after it (backend ADR 0064 and 0126, `organizer_trial`). Made-up organizers,
 * players and addresses only.
 */
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { session, type OrganizerMembership } from '#lib/features/auth/index.js';
import { myCode } from '#lib/features/players/index.js';
import * as services from '../services.js';
import AcceptInvite from './accept-invite.svelte';
import MembersPage from './members-page.svelte';

vi.mock('$app/navigation', () => ({
	goto: vi.fn(async () => {}),
	invalidateAll: vi.fn(),
	afterNavigate: vi.fn()
}));
vi.mock('#lib/features/auth/services.js', async (importOriginal) => ({
	...(await importOriginal<Record<string, unknown>>()),
	refreshSession: vi.fn(async () => ({ status: 'signed_in', email: 'admin@example.com' }))
}));
vi.mock('../services.js', async (importOriginal) => ({
	...(await importOriginal<typeof import('../services.js')>()),
	listMembers: vi.fn(),
	acceptInvite: vi.fn(),
	readMemberships: vi.fn(async () => [])
}));

const UNVERIFIED: OrganizerMembership = {
	organizer: 'G-TEST-0001',
	name: 'Saltmarsh Open Play',
	role: 'admin',
	verified: false,
	verification_requested: false,
	in_trial: false,
	trial: null
};
const IN_TRIAL: OrganizerMembership = {
	...UNVERIFIED,
	verified: true,
	in_trial: true,
	trial: { confirmed_matches: 3, matches_required: 25, earliest_end: '2027-01-10' }
};
const OPEN: OrganizerMembership = { ...UNVERIFIED, verified: true };

beforeEach(() => {
	vi.mocked(services.listMembers).mockResolvedValue([
		{ player: 'P-TEST-0001', display_name: 'Marit Holloway', role: 'admin', you: true },
		{ player: 'P-TEST-0002', display_name: 'Ottoline Reed', role: 'admin', you: false },
		{ player: 'P-TEST-0003', display_name: 'Corin Ashby', role: 'match_manager', you: false }
	]);
	session.apply({ status: 'signed_in', email: 'admin@example.com' });
	session.mfaEnrolled = true;
	myCode.status = 'ready';
});
afterEach(() => {
	myCode.reset();
	session.reset();
});

const COUNTS =
	/trial, a match counts once a player on each team confirms it, or an OPEN moderator releases it\./;
const AFTER = /for matches recorded after it\./;
const KEY = 'made-up_key'.padEnd(43, '0');
const said = (element: Element) => (element.textContent ?? '').replace(/\s+/g, ' ');

async function members(membership: OrganizerMembership) {
	session.organizers = [membership];
	const screen = await render(MembersPage, { code: membership.organizer });
	await expect.element(screen.getByTestId('member').first()).toBeVisible();
	return screen;
}
async function accepted(joined: OrganizerMembership) {
	vi.mocked(services.acceptInvite).mockResolvedValue(joined);
	const screen = await render(AcceptInvite, { inviteKey: KEY });
	await screen.getByRole('button', { name: 'Accept invite' }).click();
	await expect.element(screen.getByRole('link', { name: 'Go to Organize' })).toBeVisible();
	return screen;
}

it('promises no authority before the accept, and says that there may be a wait', async () => {
	const screen = await render(AcceptInvite, { inviteKey: KEY });
	await expect.element(screen.getByRole('button', { name: 'Accept invite' })).toBeVisible();
	expect(said(screen.container)).not.toMatch(/you can act for the organizer/);
	expect(said(screen.container)).toMatch(
		/You may have to wait before you can do anything for it\./
	);
});

it.each([
	['the Members page', members],
	['an accepted invite', accepted]
])(
	'%s tells in the trial when a match counts, and not that the wait decides it',
	async (_, show) => {
		const text = said((await show(IN_TRIAL)).container);
		expect(text).not.toContain('matches that count');
		expect(text).toMatch(/waits? for a while before (they|you) can do anything/);
		expect(text).toMatch(COUNTS);
		expect(text).toMatch(AFTER);
	}
);

it.each([
	['the Members page', members],
	['an accepted invite', accepted]
])('%s keeps its text about the wait out of the trial', async (_, show) => {
	const text = said((await show(OPEN)).container);
	expect(text).toMatch(/waits? for a while before (they|you) can record matches that count/);
	expect(text).not.toContain('trial');
});

it.each([
	['the Members page', members],
	['an accepted invite', accepted]
])('%s limits what starts after the trial, before OPEN verifies the organizer', async (_, show) => {
	expect(said((await show(UNVERIFIED)).container)).toMatch(AFTER);
});

it.each([
	['not verified', UNVERIFIED],
	['in its trial', IN_TRIAL]
])(
	'a role confirm limits what starts after the trial, for an organizer %s',
	async (_, membership) => {
		const screen = await members(membership);
		await screen.getByRole('button', { name: 'Make admin, Corin Ashby', exact: true }).click();
		const dialog = screen.getByRole('alertdialog');
		await expect.element(dialog).toBeVisible();
		expect(said(dialog.element())).toMatch(AFTER);
	}
);
