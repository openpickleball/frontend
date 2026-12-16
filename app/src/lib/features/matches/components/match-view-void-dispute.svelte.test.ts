import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import { toast } from 'svelte-sonner';
import { AppError, type AppErrorKind } from '#lib/api/index.js';
import { buildCode, type Match, type MatchCode, type VoidDispute } from '#lib/domain/index.js';
import { session } from '#lib/features/auth/index.js';
import { myCode } from '#lib/features/players/index.js';
import { matchCache } from '../cache.svelte.js';
import * as services from '../services.js';
import { TAMSIN, viewerMatch, voidedMatch } from '../testing.js';
import MatchView from './match-view.svelte';

// A player disputes an organizer's void and withdraws on the match page (plan `void-disputes`).
// The services are stand-ins.
vi.mock('../services.js', async (importOriginal) => ({
	...(await importOriginal<typeof import('../services.js')>()),
	disputeMatch: vi.fn(),
	disputeVoid: vi.fn(),
	findHold: vi.fn(),
	findOrganizerDispute: vi.fn(),
	findOrganizerVoidDispute: vi.fn(),
	getMatch: vi.fn(),
	withdrawDispute: vi.fn(),
	withdrawVoidDispute: vi.fn()
}));
const mocked = vi.mocked(services);
vi.mock('$app/navigation', () => ({ goto: vi.fn(async () => {}) }));
vi.mock('svelte-sonner', () => ({ toast: vi.fn() }));

const A = buildCode('match', '7QK2H9WD3NF') as MatchCode;
const B = buildCode('match', 'FXD00000001') as MatchCode;
const CHANGED = 'This match changed. Here is where it stands.';

const other: Partial<VoidDispute> = { open: true, endsOn: '2027-01-11' };
const voided = (code: MatchCode = A) => voidedMatch({}, { code });
const mine = (code: MatchCode = A) =>
	voidedMatch({ ...other, mine: 'open', canDisputeUntil: null }, { code });
const withdrawn = (dispute: Partial<VoidDispute> = {}) =>
	voidedMatch({ mine: 'withdrawn', canDisputeUntil: null, ...dispute });
const upheld = () => voidedMatch({ outcome: 'upheld', mine: 'closed', canDisputeUntil: null });

const refusal = (kind: AppErrorKind, status: number) =>
	new AppError({ kind, status, code: kind, message: 'No.', fields: {} });

beforeEach(() => {
	vi.resetAllMocks();
	matchCache.reset();
	myCode.reset();
	matchCache.setOwnerSource(() => (session.email ? `${session.email}|${TAMSIN}` : null));
	session.apply({ status: 'signed_in', email: 'player@example.com' });
	session.organizers = [];
	myCode.code = TAMSIN;
	myCode.status = 'ready';
	mocked.findHold.mockResolvedValue(null);
	mocked.findOrganizerDispute.mockResolvedValue(null);
});

afterEach(() => {
	session.reset();
});

/** The page opens on the first match, and a read finds each as it is here. */
async function open(...matches: Match[]) {
	matchCache.rememberAll(matches);
	mocked.getMatch.mockImplementation(async (code) => matches.find((m) => m.code === code)!);
	return render(MatchView, { code: matches[0].code });
}

const panel = page.getByTestId('status-panel');
const heading = page.getByRole('heading', { name: 'Voided' });
const dialog = page.getByRole('alertdialog');
const disputeButton = panel.getByRole('button', { name: 'Dispute this void' });
const withdrawButton = panel.getByRole('button', { name: 'Withdraw my dispute' });

async function dispute() {
	await disputeButton.click();
	await dialog.getByRole('button', { name: 'Dispute void' }).click();
}
async function withdraw() {
	await withdrawButton.click();
	await dialog.getByRole('button', { name: 'Withdraw dispute' }).click();
}

describe('MatchView, disputing a void', () => {
	it('asks first, then says the organizer can settle it', async () => {
		mocked.disputeVoid.mockResolvedValue(mine());
		await open(voided());

		await disputeButton.click();
		await expect.element(dialog.getByText(/you can only dispute a void once/)).toBeVisible();
		await expect.element(dialog.getByRole('textbox')).not.toBeInTheDocument();
		expect(mocked.disputeVoid).not.toHaveBeenCalled();
		await dialog.getByRole('button', { name: 'Dispute void' }).click();

		await expect.element(panel.getByText(/^You disputed this void\./)).toBeVisible();
		await expect.element(heading).toHaveFocus();
		expect(mocked.disputeVoid).toHaveBeenCalledExactlyOnceWith(A);
		expect(mocked.disputeMatch).not.toHaveBeenCalled();
		expect(vi.mocked(toast).mock.calls).toEqual([['Void disputed. The match stays voided.']]);
	});

	it("lets a player join another player's open dispute", async () => {
		mocked.disputeVoid.mockResolvedValue(mine());
		await open(voidedMatch(other));
		await expect.element(panel.getByText(/You can dispute it too until 10 Jan 2027/)).toBeVisible();
		await dispute();
		await expect.element(withdrawButton).toBeVisible();
	});

	it('says it was used when the answer has no open dispute of theirs', async () => {
		mocked.disputeVoid.mockResolvedValue(withdrawn());
		await open(voided());
		await dispute();
		await expect
			.element(panel.getByRole('alert'))
			.toHaveTextContent("You already disputed this void once, so you can't dispute it again.");
		await expect.element(heading).toHaveFocus();
		expect(toast).not.toHaveBeenCalled();
	});

	it('reads the match again on a conflict, and says why', async () => {
		await open(voided());
		await expect.element(disputeButton).toBeVisible();
		mocked.disputeVoid.mockRejectedValue(refusal('conflict', 409));
		mocked.getMatch.mockResolvedValue(upheld());
		await dispute();
		await expect
			.element(panel.getByRole('alert').getByText(/You can't dispute this void now\./))
			.toBeVisible();
		await expect.element(panel.getByText(/the event's organizer kept it/)).toBeVisible();
		await expect.element(heading).toHaveFocus();
		expect(vi.mocked(toast).mock.calls).toEqual([[CHANGED]]);
	});

	it('keeps the button, with focus on it, when the call fails', async () => {
		mocked.disputeVoid.mockRejectedValue(refusal('server', 500));
		await open(voided());
		await dispute();
		await expect.element(panel.getByRole('alert')).toBeVisible();
		await expect.element(disputeButton).toHaveFocus();
	});

	it('Cancel sends nothing and gives focus back', async () => {
		await open(voided());
		await disputeButton.click();
		await dialog.getByRole('button', { name: 'Cancel' }).click();
		await expect.element(disputeButton).toHaveFocus();
		expect(mocked.disputeVoid).not.toHaveBeenCalled();
	});
});

describe('MatchView, withdrawing the dispute of a void', () => {
	it.each([
		['the last one', withdrawn(), 'Dispute withdrawn. The match stays voided.'],
		[
			'one of several',
			withdrawn(other),
			'Dispute withdrawn. Another player still disputes this void.'
		]
	])('says where it stands after %s', async (_, answer, said) => {
		mocked.withdrawVoidDispute.mockResolvedValue(answer);
		await open(mine());
		await withdrawButton.click();
		await expect
			.element(dialog.getByText(/^You can't dispute this void again after you withdraw/))
			.toBeVisible();
		await dialog.getByRole('button', { name: 'Withdraw dispute' }).click();

		await expect.element(panel.getByText(/^You withdrew your dispute/)).toBeVisible();
		await expect.element(heading).toHaveFocus();
		await expect.element(disputeButton).not.toBeInTheDocument();
		expect(mocked.withdrawDispute).not.toHaveBeenCalled();
		expect(vi.mocked(toast).mock.calls).toEqual([[said]]);
	});

	it('says why a refused one did nothing, next to where the match stands now', async () => {
		await open(mine());
		await expect.element(withdrawButton).toBeVisible();
		mocked.withdrawVoidDispute.mockRejectedValue(refusal('conflict', 409));
		mocked.getMatch.mockResolvedValue(upheld());
		await withdraw();
		await expect
			.element(
				panel
					.getByRole('alert')
					.getByText(/There's no dispute of yours to withdraw on this void now\./)
			)
			.toBeVisible();
		await expect.element(heading).toHaveFocus();
	});
});

describe('MatchView when the void dispute changes elsewhere', () => {
	it('says the match changed when a fresh read changes only the void dispute', async () => {
		matchCache.remember(mine());
		mocked.getMatch.mockResolvedValue(upheld());
		await render(MatchView, { code: A });
		await expect.poll(() => vi.mocked(toast).mock.calls).toEqual([[CHANGED]]);
	});

	it('says nothing when nothing changed', async () => {
		await open(voided());
		await expect.poll(() => mocked.getMatch.mock.calls.length).toBe(1);
		await expect.element(disputeButton).toBeVisible();
		expect(toast).not.toHaveBeenCalled();
	});

	it('reads as before when the API sends no void dispute', async () => {
		await open(viewerMatch({}, { status: 'voided' }));
		await expect
			.element(
				panel.getByText("This match was voided, so it doesn't count towards anyone's history.")
			)
			.toBeVisible();
		await expect.element(disputeButton).not.toBeInTheDocument();
		await expect.element(withdrawButton).not.toBeInTheDocument();
	});

	it('leads to Matches once the organizer restored the match', async () => {
		await open(voidedMatch({ outcome: 'restored', mine: 'closed', canDisputeUntil: null }));
		await expect
			.element(panel.getByRole('link', { name: 'Go to your matches' }))
			.toHaveAttribute('href', `/players/${TAMSIN}/matches`);
	});
});

describe('MatchView when an answer about a void comes late', () => {
	it('changes nothing on the next match, and never acts on it', async () => {
		const done = Promise.withResolvers<Match>();
		mocked.disputeVoid.mockReturnValue(done.promise);
		const screen = await open(voided(A), voided(B));
		await dispute();
		await screen.rerender({ code: B });
		await expect
			.element(page.getByRole('region', { name: 'Details' }).getByText(B, { exact: true }))
			.toBeVisible();

		done.resolve(mine(A));

		await expect.poll(() => matchCache.get(A)?.voidDispute?.mine).toBe('open');
		await expect.element(disputeButton).toHaveAttribute('aria-disabled', 'false');
		expect(mocked.disputeVoid).toHaveBeenCalledExactlyOnceWith(A);
		await expect.element(panel.getByRole('alert')).not.toBeInTheDocument();
	});

	it.each([
		['an answer', (done: PromiseWithResolvers<Match>) => done.resolve(mine())],
		['a refusal', (done: PromiseWithResolvers<Match>) => done.reject(refusal('conflict', 409))]
	])("puts %s for A in no cache of B's, and says nothing", async (_, settle) => {
		const done = Promise.withResolvers<Match>();
		mocked.disputeVoid.mockReturnValue(done.promise);
		await open(voided());
		await dispute();
		await expect.poll(() => mocked.disputeVoid.mock.calls.length).toBe(1);
		const reads = mocked.getMatch.mock.calls.length;
		session.apply({ status: 'signed_out' });
		session.apply({ status: 'signed_in', email: 'b@example.com' });

		settle(done);
		await new Promise((resolve) => setTimeout(resolve, 50));

		expect(matchCache.get(A)).toBeUndefined();
		expect(toast).not.toHaveBeenCalled();
		expect(mocked.getMatch.mock.calls.length).toBe(reads);
	});
});
