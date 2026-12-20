import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import { goto } from '$app/navigation';
import { toast } from 'svelte-sonner';
import { AppError, type AppErrorKind } from '#lib/api/index.js';
import { buildCode, type Match, type MatchCode } from '#lib/domain/index.js';
import { session } from '#lib/features/auth/index.js';
import { myCode } from '#lib/features/players/index.js';
import * as record from '#lib/features/record-match/index.js';
import { matchCache } from '../cache.svelte.js';
import * as services from '../services.js';
import {
	BEA,
	KIT,
	kit,
	oren,
	deletedPlayer,
	sampleMatch,
	tamsin,
	team,
	voidedMatch
} from '../testing.js';
import MatchView from './match-view.svelte';
import OrganizerDisputes from './organizer-disputes.svelte';
import SettleView from './settle-view.svelte';

// Where a member settles the dispute of a void (plan `void-disputes`): the match page, the
// correction page and the organizer area. The services are stand-ins.
vi.mock('../services.js', async (importOriginal) => ({
	...(await importOriginal<typeof import('../services.js')>()),
	findHold: vi.fn(),
	findOrganizerDispute: vi.fn(),
	findOrganizerVoidDispute: vi.fn(),
	getMatch: vi.fn(),
	listOrganizerDisputes: vi.fn(),
	listOrganizerVoidDisputes: vi.fn(),
	resolveVoidDispute: vi.fn()
}));
vi.mock('#lib/features/record-match/service.js', async (importOriginal) => ({
	...(await importOriginal<typeof record>()),
	correctDisputedMatch: vi.fn(),
	correctDisputedVoid: vi.fn()
}));
const mocked = vi.mocked(services);
const correctVoid = vi.mocked(record.correctDisputedVoid);
const correctMatch = vi.mocked(record.correctDisputedMatch);
vi.mock('svelte-sonner', () => ({ toast: vi.fn() }));
vi.mock('$app/navigation', () => ({ goto: vi.fn(async () => {}), afterNavigate: vi.fn() }));

const EVENT = { code: 'E-TEST-0001', name: 'Test Winter League', organizer: 'O-TEST-0001' };
const MEMBER = {
	organizer: EVENT.organizer,
	name: 'Test Paddle League',
	role: 'match_manager' as const,
	verified: true,
	verification_requested: false,
	in_trial: false,
	trial: null
};
const toSettle = (overrides: Partial<Match> = {}) =>
	voidedMatch(
		{ open: true, endsOn: '2027-01-11', canDisputeUntil: null },
		{ viewerSide: null, event: EVENT, ...overrides }
	);
const MATCH = toSettle();
const CODE = MATCH.code;
const NEW = sampleMatch({ code: buildCode('match', 'X4NC2GHJ9VQ') as MatchCode, event: EVENT });
const refusal = (kind: AppErrorKind, status: number) =>
	new AppError({ kind, status, code: kind, message: 'No.', fields: {} });

beforeEach(() => {
	vi.resetAllMocks();
	matchCache.reset();
	myCode.reset();
	matchCache.setOwnerSource(() => (session.email ? `${session.email}|${KIT}` : null));
	session.apply({ status: 'signed_in', email: 'a@example.com' });
	session.organizers = [MEMBER];
	session.mfaEnrolled = true;
	myCode.code = KIT;
	myCode.status = 'ready';
	mocked.getMatch.mockRejectedValue(refusal('not_found', 404));
	mocked.findHold.mockResolvedValue(null);
	mocked.findOrganizerDispute.mockResolvedValue(null);
	mocked.findOrganizerVoidDispute.mockResolvedValue(MATCH);
	mocked.listOrganizerDisputes.mockResolvedValue({ items: [], count: 0 });
	mocked.listOrganizerVoidDisputes.mockResolvedValue({ items: [], count: 0 });
});
afterEach(() => session.reset());

const keepOrRestore = page.getByRole('button', { name: 'Keep or restore' });
const reason = page.getByRole('textbox', { name: 'Reason' });

describe('the match page, for a member who did not play', () => {
	it('reads the match from the disputed voids, and offers to settle it', async () => {
		await render(MatchView, { code: CODE });
		await expect.element(keepOrRestore).toBeVisible();
		await expect
			.element(page.getByTestId('status-panel').getByText(/^A player disputed this void\./))
			.toBeVisible();
		await expect
			.element(page.getByRole('button', { name: 'Dispute this void' }))
			.not.toBeInTheDocument();
	});

	it('is not found when neither list has it, and an error when the list failed', async () => {
		mocked.findOrganizerVoidDispute.mockResolvedValue(null);
		const screen = await render(MatchView, { code: CODE });
		await expect.element(page.getByText("We couldn't find this match")).toBeVisible();
		screen.unmount();
		mocked.findOrganizerVoidDispute.mockRejectedValue(refusal('server', 500));
		await render(MatchView, { code: CODE });
		await expect.element(page.getByText("This match didn't load.")).toBeVisible();
	});

	it('asks again once the memberships are known', async () => {
		session.organizers = null;
		await render(MatchView, { code: CODE });
		await expect.element(page.getByText("We couldn't find this match")).toBeVisible();
		session.organizers = [MEMBER];
		await expect.element(keepOrRestore).toBeVisible();
	});

	it('says the void is no longer disputed, after a conflict on a match it can no longer read', async () => {
		mocked.resolveVoidDispute.mockRejectedValue(refusal('conflict', 409));
		await render(MatchView, { code: CODE });
		await keepOrRestore.click();
		await page.getByRole('radio', { name: /Keep the void/ }).click();
		await reason.fill('Checked.');
		mocked.findOrganizerVoidDispute.mockResolvedValue(null);
		await page.getByRole('button', { name: 'Settle the dispute' }).click();
		const gone = page.getByRole('heading', {
			name: 'This void is no longer disputed, so there is nothing to settle.'
		});
		await expect.element(gone).toHaveFocus();
		await expect.element(page.getByRole('link', { name: 'Back to disputes' })).toBeVisible();
	});

	it('gives no settle controls to a player of the match', async () => {
		mocked.getMatch.mockResolvedValue(voidedMatch({}, { event: EVENT }));
		session.organizers = [];
		await render(MatchView, { code: CODE });
		await expect.element(page.getByRole('button', { name: 'Dispute this void' })).toBeVisible();
		await expect.element(keepOrRestore).not.toBeInTheDocument();
		expect(mocked.findOrganizerVoidDispute).not.toHaveBeenCalled();
	});
});

describe('the correction page, for a disputed void', () => {
	const save = page.getByRole('button', { name: 'Save the correction' });

	it('sends the right result as the correction of a void, in its own words', async () => {
		correctVoid.mockResolvedValue({ match: NEW });
		await render(SettleView, { code: CODE });
		await expect
			.element(page.getByRole('heading', { level: 1, name: 'Record the right result' }))
			.toBeVisible();
		await expect
			.element(page.getByText(/If the players are wrong,\s+keep the void instead\./))
			.toBeVisible();
		await expect
			.element(save)
			.toHaveAccessibleDescription(
				'This records the right result as a new match with a new match code. The voided match stays voided.'
			);
		matchCache.remember(MATCH);
		await reason.fill('The sheet says 11 to 4.');
		await save.click();
		await vi.waitFor(() => expect(goto).toHaveBeenCalledWith('/organizer'));
		expect(correctVoid.mock.calls[0][0]).toBe(CODE);
		expect(correctVoid.mock.calls[0][2]).toBe('The sheet says 11 to 4.');
		expect(correctMatch).not.toHaveBeenCalled();
		expect(vi.mocked(toast).mock.calls).toEqual([
			['Dispute settled. The right result was recorded as a new match.']
		]);
		expect(matchCache.get(CODE)).toBeUndefined();
		expect(matchCache.get(NEW.code)).toEqual(NEW);
	});

	it('says why when the void is no longer disputed', async () => {
		correctVoid.mockRejectedValue(refusal('conflict', 409));
		await render(SettleView, { code: CODE });
		await reason.fill('Checked.');
		mocked.findOrganizerVoidDispute.mockResolvedValue(null);
		await save.click();
		await expect
			.element(page.getByText('This void is no longer disputed, so there is nothing to settle.'))
			.toHaveFocus();
	});

	it('says so in the form while the list still has it', async () => {
		correctVoid.mockRejectedValue(refusal('conflict', 409));
		await render(SettleView, { code: CODE });
		await reason.fill('Checked.');
		await save.click();
		await expect
			.element(page.getByText('This void is no longer disputed, so there is nothing to settle.'))
			.toBeVisible();
		await expect
			.element(page.getByText(/This match is no longer disputed/))
			.not.toBeInTheDocument();
	});

	it('offers to keep or restore for a match with a hidden player', async () => {
		mocked.findOrganizerVoidDispute.mockResolvedValue(
			toSettle({ teamA: team('a', tamsin, oren), teamB: team('b', deletedPlayer, kit) })
		);
		await render(SettleView, { code: CODE });
		await expect
			.element(
				page.getByText(
					"A player in this match has a deleted or inactive account, so the app can't name them in a correction. You can still keep the void or restore the match."
				)
			)
			.toBeVisible();
		await expect.element(save).not.toBeInTheDocument();
	});

	it("keeps A's correction from B when the account changed meanwhile", async () => {
		const done = Promise.withResolvers<{ match: Match }>();
		correctVoid.mockReturnValue(done.promise);
		await render(SettleView, { code: CODE });
		await reason.fill('Checked.');
		await save.click();
		await expect.element(page.getByRole('button', { name: 'Saving…' })).toBeVisible();
		session.apply({ status: 'signed_out' });
		session.apply({ status: 'signed_in', email: 'b@example.com' });
		session.organizers = [MEMBER];
		session.mfaEnrolled = true;
		myCode.code = BEA;
		done.resolve({ match: NEW });
		await new Promise((resolve) => setTimeout(resolve, 100));
		expect(matchCache.get(NEW.code)).toBeUndefined();
		expect(toast).not.toHaveBeenCalled();
		expect(goto).not.toHaveBeenCalled();
	});
});

describe('the organizer area', () => {
	const section = page.getByRole('region', { name: 'Disputed voids to settle' });
	const disputes = page.getByRole('region', { name: 'Disputes to settle' });

	it('lists the disputed voids after the disputes, each row opening its match', async () => {
		mocked.listOrganizerVoidDisputes.mockResolvedValue({ items: [MATCH], count: 1 });
		await render(OrganizerDisputes);
		await expect
			.element(section.getByRole('list').getByRole('link').first())
			.toHaveAttribute('href', `/matches/${CODE}`);
		const titles = page.getByRole('heading', { level: 2, name: /^Disput.* to settle$/ }).elements();
		expect(titles.map((h) => h.textContent?.trim())).toEqual([
			'Disputes to settle',
			'Disputed voids to settle'
		]);
	});

	it('has no such section when there are none', async () => {
		await render(OrganizerDisputes);
		await expect.element(disputes.getByText('No disputes to settle')).toBeVisible();
		await expect.poll(() => mocked.listOrganizerVoidDisputes.mock.calls.length).toBe(1);
		await expect.element(section).not.toBeInTheDocument();
	});

	it('shows either list when the other did not load', async () => {
		mocked.listOrganizerVoidDisputes.mockRejectedValue(refusal('server', 500));
		const screen = await render(OrganizerDisputes);
		await expect.element(section.getByRole('button', { name: 'Try again' })).toBeVisible();
		await expect.element(disputes.getByText('No disputes to settle')).toBeVisible();
		screen.unmount();
		mocked.listOrganizerDisputes.mockRejectedValue(refusal('server', 500));
		mocked.listOrganizerVoidDisputes.mockResolvedValue({ items: [MATCH], count: 1 });
		await render(OrganizerDisputes);
		await expect.element(disputes.getByRole('button', { name: 'Try again' })).toBeVisible();
		await expect.element(section.getByRole('list')).toBeVisible();
	});

	it('asks for nothing without two-factor, or for an account that is no member', async () => {
		session.mfaEnrolled = false;
		const screen = await render(OrganizerDisputes);
		await expect.element(disputes.getByText(/You need two-factor sign-in/)).toBeVisible();
		screen.unmount();
		session.mfaEnrolled = true;
		session.organizers = [];
		await render(OrganizerDisputes);
		expect(mocked.listOrganizerVoidDisputes).not.toHaveBeenCalled();
	});
});
