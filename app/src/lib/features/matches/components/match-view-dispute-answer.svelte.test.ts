import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import { toast } from 'svelte-sonner';
import { AppError } from '#lib/api/index.js';
import type { Match } from '#lib/domain/index.js';
import { session } from '#lib/features/auth/index.js';
import { myCode } from '#lib/features/players/index.js';
import { matchCache } from '../cache.svelte.js';
import * as services from '../services.js';
import { TAMSIN, sampleMatch, viewerMatch } from '../testing.js';
import MatchView from './match-view.svelte';

// What the page says from the answer to a dispute or a withdraw. The services are stand-ins.
vi.mock('../services.js', async (importOriginal) => ({
	...(await importOriginal<typeof import('../services.js')>()),
	disputeMatch: vi.fn(),
	findHold: vi.fn(),
	findOrganizerDispute: vi.fn(),
	findOrganizerVoidDispute: vi.fn(),
	getMatch: vi.fn(),
	withdrawDispute: vi.fn()
}));
const mocked = vi.mocked(services);
vi.mock('$app/navigation', () => ({ goto: vi.fn(async () => {}) }));
vi.mock('svelte-sonner', () => ({ toast: vi.fn() }));

const code = () => sampleMatch().code;

beforeEach(() => {
	vi.resetAllMocks();
	matchCache.reset();
	myCode.reset();
	matchCache.setOwnerSource(() => myCode.code);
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

/** The page opens on this match, and every read finds it so. */
async function open(match: Match) {
	matchCache.remember(match);
	mocked.getMatch.mockResolvedValue(match);
	await render(MatchView, { code: code() });
}

describe('MatchView after the only dispute of a confirmed match is withdrawn', () => {
	const disputed = () =>
		viewerMatch({ a: true, b: true, decision: 'dispute' }, { status: 'disputed' });
	const confirmed = (viewerState: Match['viewerState']) =>
		viewerMatch({ a: true, b: true, decision: 'withdraw' }, { status: 'confirmed', viewerState });

	async function withdraw() {
		await page.getByRole('button', { name: 'Withdraw my dispute' }).click();
		await page.getByRole('button', { name: 'Withdraw dispute' }).click();
	}

	it('says only that it was withdrawn when the match is still on hold', async () => {
		matchCache.rememberHolds([{ match: disputed(), vouched: false }]);
		mocked.findHold.mockResolvedValue({ match: disputed(), vouched: false });
		mocked.withdrawDispute.mockResolvedValue(confirmed('needs-you'));
		await open(disputed());

		await withdraw();

		await expect.element(page.getByRole('heading', { name: 'On hold' })).toHaveFocus();
		expect(toast).toHaveBeenCalledExactlyOnceWith('Dispute withdrawn.');
	});

	it('says the same when only the answer shows the hold', async () => {
		// The holds list leaves out an event match for its players, who can't vouch for it.
		mocked.withdrawDispute.mockResolvedValue(confirmed('on-hold'));
		await open(disputed());

		await withdraw();

		await expect.poll(() => vi.mocked(toast).mock.calls).toEqual([['Dispute withdrawn.']]);
	});

	it('says the match counts again when it is not on hold', async () => {
		mocked.withdrawDispute.mockResolvedValue(confirmed('confirmed'));
		await open(disputed());

		await withdraw();

		await expect
			.poll(() => vi.mocked(toast).mock.calls)
			.toEqual([['Dispute withdrawn. The match counts again.']]);
	});
});

describe('MatchView when a used dispute meets a dispute by another player', () => {
	// The player disputed, withdrew and confirmed, so their latest decision is the confirm. Another
	// player disputed since, and this page is out of date.
	for (const [label, stale, button] of [
		[
			'confirmed',
			viewerMatch({ a: true, b: true, decision: 'confirm' }, { status: 'confirmed' }),
			'Dispute'
		],
		['pending', viewerMatch(), "Didn't happen or wrong players"]
	] as const) {
		it(`says the dispute was used, from a stale ${label} page`, async () => {
			mocked.disputeMatch.mockResolvedValue(
				viewerMatch({ a: true, b: true, decision: 'confirm' }, { status: 'disputed' })
			);
			await open(stale);

			await page.getByRole('button', { name: button, exact: true }).click();
			await page.getByRole('button', { name: 'Dispute match' }).click();

			await expect
				.element(page.getByTestId('status-panel').getByRole('alert'))
				.toHaveTextContent("You already disputed this match once, so you can't dispute it again.");
			await expect.element(page.getByRole('heading', { name: 'Disputed' })).toHaveFocus();
			await expect
				.element(page.getByRole('region', { name: 'Something wrong?' }))
				.not.toBeInTheDocument();
			expect(toast).not.toHaveBeenCalled();
		});
	}

	it('says the same when the organizer already settled the dispute as confirmed', async () => {
		mocked.disputeMatch.mockResolvedValue(
			viewerMatch({ a: true, b: true, decision: 'dispute' }, { status: 'confirmed' })
		);
		await open(viewerMatch({ a: true, b: true, decision: 'confirm' }, { status: 'confirmed' }));

		await page.getByRole('button', { name: 'Dispute', exact: true }).click();
		await page.getByRole('button', { name: 'Dispute match' }).click();

		await expect
			.element(page.getByTestId('status-panel').getByRole('alert'))
			.toHaveTextContent("You already disputed this match once, so you can't dispute it again.");
		expect(toast).not.toHaveBeenCalled();
	});
});

describe("MatchView when the API's dispute answers change", () => {
	// The organizer settled the player's dispute, and another player disputed the match since.
	const settled = () =>
		viewerMatch(
			{ a: true, b: true, decision: 'dispute' },
			{ status: 'disputed', canWithdrawDispute: false }
		);
	const mine = () => viewerMatch({ a: true, b: true, decision: 'dispute' }, { status: 'disputed' });
	const confirmed = (overrides: Partial<Match> = {}) =>
		viewerMatch({ a: true, b: true, decision: 'confirm' }, { status: 'confirmed', ...overrides });
	const CHANGED = 'This match changed. Here is where it stands.';

	it('says the dispute was used when the answer is disputed but has no open dispute of theirs', async () => {
		mocked.disputeMatch.mockResolvedValue(settled());
		await open(confirmed());

		await page.getByRole('button', { name: 'Dispute', exact: true }).click();
		await page.getByRole('button', { name: 'Dispute match' }).click();

		await expect
			.element(page.getByTestId('status-panel').getByRole('alert'))
			.toHaveTextContent("You already disputed this match once, so you can't dispute it again.");
		await expect
			.element(page.getByRole('button', { name: 'Withdraw my dispute' }))
			.not.toBeInTheDocument();
		expect(toast).not.toHaveBeenCalled();
	});

	for (const [label, before, after] of [
		['whether they can dispute', confirmed(), confirmed({ canDispute: false })],
		['whether they can withdraw', mine(), settled()]
	] as const) {
		it(`says the match changed when a fresh read changes only ${label}`, async () => {
			matchCache.remember(before);
			mocked.getMatch.mockResolvedValue(after);
			await render(MatchView, { code: code() });

			await expect.poll(() => vi.mocked(toast).mock.calls).toEqual([[CHANGED]]);
			await expect
				.element(page.getByRole('button', { name: /^(Dispute|Withdraw my dispute)$/ }))
				.not.toBeInTheDocument();
		});
	}

	it('says it after a refused withdraw too, when the match is still disputed', async () => {
		await open(mine());
		mocked.withdrawDispute.mockRejectedValue(
			new AppError({ kind: 'conflict', status: 409, code: 'conflict', message: 'No.', fields: {} })
		);
		await page.getByRole('button', { name: 'Withdraw my dispute' }).click();
		mocked.getMatch.mockResolvedValue(settled());
		await page.getByRole('button', { name: 'Withdraw dispute' }).click();

		await expect
			.element(page.getByRole('alert').getByText(/no dispute of yours to withdraw/))
			.toBeVisible();
		await expect.element(page.getByText(/^A player disputed this match/)).toBeVisible();
		await expect
			.element(page.getByRole('button', { name: 'Withdraw my dispute' }))
			.not.toBeInTheDocument();
		await expect.element(page.getByRole('heading', { name: 'Disputed' })).toHaveFocus();
		expect(vi.mocked(toast).mock.calls).toEqual([[CHANGED]]);
	});
});
