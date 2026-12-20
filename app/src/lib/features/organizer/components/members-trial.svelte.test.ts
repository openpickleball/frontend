/**
 * What an organizer's trial holds back (frontend#517). Verification starts a trial. During it a
 * member can add Events and upload results files, but the organizer can't settle a dispute, or add,
 * correct or void a match one by one (backend ADR 0064 and 0126). So no text may say that a member
 * can do those in the trial, or as soon as OPEN verifies the organizer. Made-up organizers, players
 * and addresses only.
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
const PHASES: [string, OrganizerMembership][] = [
	['an organizer that is not verified', UNVERIFIED],
	['an organizer in its trial', IN_TRIAL]
];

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

/** Every sentence that names what the trial holds back also says that it waits for the trial. */
function expectTrialTold(element: Element) {
	const text = (element.textContent ?? '').replace(/\s+/g, ' ');
	const sentences = text.split(/(?<=\.) ?/);
	const held = /disputes?|recording matches|records? matches|one by one/i;
	const about = sentences.filter((s) => held.test(s) && !/matches that count/.test(s));
	expect(about.join(' ')).toMatch(/settl\w+ disputes/i);
	expect(about.join(' ')).toMatch(/void\w* a match one by one/i);
	for (const sentence of about) {
		expect(sentence).not.toMatch(/Once OPEN verifies|once it does|can still|can then/);
		expect(sentence).toMatch(/until|after/i);
	}
	expect(text).toMatch(/\btrial\b/);
	expect(text).toMatch(/Events/);
	expect(text).toMatch(/results files/);
}

it.each(PHASES)(
	'the Members page tells what waits for the trial, for %s',
	async (_, membership) => {
		session.organizers = [membership];
		const screen = await render(MembersPage, { code: membership.organizer });
		await expect.element(screen.getByTestId('member').first()).toBeVisible();
		expectTrialTold(screen.container);
	}
);

it.each(
	PHASES.flatMap(([phase, membership]) =>
		[
			'Make admin, Corin Ashby',
			'Make match manager, Ottoline Reed',
			'Make match manager, Marit Holloway'
		].map((button) => [button, phase, membership] as const)
	)
)('the confirm of "%s" tells what waits for the trial, for %s', async (name, _, membership) => {
	session.organizers = [membership];
	const screen = await render(MembersPage, { code: membership.organizer });
	await screen.getByRole('button', { name, exact: true }).click();
	const dialog = screen.getByRole('alertdialog');
	await expect.element(dialog).toBeVisible();
	expectTrialTold(dialog.element());
});

it.each(PHASES)('an accepted invite tells what waits for the trial, for %s', async (_, joined) => {
	vi.mocked(services.acceptInvite).mockResolvedValue(joined);
	const screen = await render(AcceptInvite, { inviteKey: 'made-up_key'.padEnd(43, '0') });
	await screen.getByRole('button', { name: 'Accept invite' }).click();
	await expect.element(screen.getByRole('link', { name: 'Go to Organize' })).toBeVisible();
	expectTrialTold(screen.container);
});
