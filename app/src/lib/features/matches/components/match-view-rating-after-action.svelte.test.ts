import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import { toast } from 'svelte-sonner';
import { AppError } from '#lib/api/index.js';
import { buildCode, type Match, type MatchCode } from '#lib/domain/index.js';
import { session } from '#lib/features/auth/index.js';
import { myCode } from '#lib/features/players/index.js';
import { matchCache } from '../cache.svelte.js';
import * as services from '../services.js';
import { KIT, TAMSIN, viewerMatch } from '../testing.js';
import MatchView from './match-view.svelte';

// The answer to an action has no rating change (`MatchOut`), so the page reads the match once more
// for it (frontend#921), without waiting for the read and without a word when it fails.
vi.mock('../services.js', async (importOriginal) => ({
	...(await importOriginal<typeof import('../services.js')>()),
	confirmMatch: vi.fn(),
	disputeMatch: vi.fn(),
	findHold: vi.fn(),
	getMatch: vi.fn(),
	vouchForMatch: vi.fn(),
	withdrawDispute: vi.fn()
}));
const mocked = vi.mocked(services);
vi.mock('$app/navigation', () => ({ goto: vi.fn(async () => {}), afterNavigate: vi.fn() }));
vi.mock('svelte-sonner', () => ({ toast: vi.fn() }));

const A = buildCode('match', 'FXD00000001') as MatchCode;
const B = buildCode('match', 'FXD00000002') as MatchCode;
const WHY = 'You did better than expected, so your rating went up.';
const NONE = "We don't have a rating change to show for this match.";
const CHANGE = { delta: 0.04, provisional: false, demonstration: true };

const pending = viewerMatch({ b: true }, { code: A, ratingChange: null, ratingExplanation: null });
const disputed = viewerMatch(
	{ a: true, b: true, decision: 'dispute' },
	{ code: A, status: 'disputed', ratingChange: null, ratingExplanation: null }
);
// What an action answers with: confirmed, with no word on the rating.
const answer = viewerMatch(
	{ a: true, b: true, decision: 'confirm' },
	{ code: A, status: 'confirmed' }
);
const rated: Match = { ...answer, ratingChange: CHANGE, ratingExplanation: WHY };
const other = viewerMatch(
	{ a: true, b: true, decision: 'confirm' },
	{ code: B, status: 'confirmed', ratingChange: null, ratingExplanation: null }
);

const line = page.getByTestId('match-rating');
const why = page.getByTestId('match-rating-why');
const section = page.getByRole('region', { name: 'Your rating' });
const reads = () => mocked.getMatch.mock.calls.length;
/** Time for an answer that must change nothing to land. */
const settle = () => new Promise((resolve) => setTimeout(resolve, 50));

async function press(open: string, act?: string) {
	await page.getByRole('button', { name: open, exact: true }).click();
	if (act) await page.getByRole('alertdialog').getByRole('button', { name: act }).click();
}

/** Opens `match`. The page has read it once when this resolves. */
async function open(match: Match) {
	mocked.getMatch.mockResolvedValue(match);
	matchCache.remember(match);
	const screen = await render(MatchView, { code: match.code });
	await expect.element(page.getByRole('region', { name: 'Details' })).toBeVisible();
	await expect.poll(reads).toBe(1);
	await settle();
	return screen;
}

beforeEach(() => {
	vi.resetAllMocks();
	matchCache.reset();
	myCode.reset();
	matchCache.setOwnerSource(() => (session.email ? `${session.email}|${myCode.code}` : null));
	session.apply({ status: 'signed_in', email: 'player@example.com' });
	session.organizers = [];
	myCode.code = TAMSIN;
	myCode.status = 'ready';
	mocked.findHold.mockResolvedValue(null);
});
afterEach(() => session.reset());

describe('MatchView rating line after an action', () => {
	it('shows the change after a confirm, and says nothing more', async () => {
		await open(pending);
		await expect.element(line).toHaveTextContent('Not rated');
		mocked.confirmMatch.mockResolvedValue(answer);
		mocked.getMatch.mockResolvedValue(rated);

		await press('Confirm score');

		await expect.element(line).toHaveTextContent('Rating +0.04');
		await expect.element(why).toHaveTextContent(WHY);
		await expect.element(section.getByRole('button', { name: /^Pilot rating/ })).toBeVisible();
		expect(mocked.getMatch).toHaveBeenLastCalledWith(A, { remember: false });
		expect(reads()).toBe(2);
		expect(toast).toHaveBeenCalledTimes(1);
		await expect.poll(() => document.activeElement?.id).toBe('match-title');
	});

	it('says the change is not available while the backend has not rated the match yet', async () => {
		await open(pending);
		mocked.confirmMatch.mockResolvedValue(answer);
		mocked.getMatch.mockResolvedValue({ ...answer, ratingChange: null });
		await press('Confirm score');
		await expect.element(line).toHaveTextContent('Rating change not available');
		await expect.element(section.getByRole('button')).not.toBeInTheDocument();
		// It asks once and never again by itself.
		await settle();
		expect(reads()).toBe(2);
	});

	it('shows the text alone when the backend has a text and no change yet', async () => {
		await open(pending);
		mocked.confirmMatch.mockResolvedValue(answer);
		mocked.getMatch.mockResolvedValue({ ...answer, ratingChange: null, ratingExplanation: NONE });
		await press('Confirm score');
		await expect.element(why).toHaveTextContent(NONE);
		await expect.element(line).not.toBeInTheDocument();
		await expect.element(section.getByRole('button')).not.toBeInTheDocument();
	});

	it('keeps no older text with the change of an answer that has no text', async () => {
		await open(rated);
		mocked.disputeMatch.mockResolvedValue(answer);
		mocked.getMatch.mockResolvedValue({ ...answer, ratingChange: { ...CHANGE, delta: 0.02 } });
		await press('Dispute', 'Dispute match');
		await expect.element(line).toHaveTextContent('Rating +0.02');
		await expect.element(why).not.toBeInTheDocument();
	});

	it('shows it after a withdrawn dispute', async () => {
		await open(disputed);
		mocked.withdrawDispute.mockResolvedValue(answer);
		mocked.getMatch.mockResolvedValue(rated);
		await press('Withdraw my dispute', 'Withdraw dispute');
		await expect.element(line).toHaveTextContent('Rating +0.04');
		await expect.element(why).toHaveTextContent(WHY);
	});

	it('shows it after a dispute the backend answers with the match as it was', async () => {
		await open(rated);
		mocked.disputeMatch.mockResolvedValue(answer);
		await press('Dispute', 'Dispute match');
		await expect.poll(reads).toBe(2);
		await expect.element(line).toHaveTextContent('Rating +0.04');
		await expect.element(why).toHaveTextContent(WHY);
	});

	it('keeps it after a vouch, also when the holds list gives the match without it', async () => {
		const held: Match = { ...answer, viewerState: 'needs-you' };
		const hold = { match: held, vouched: false };
		matchCache.rememberHolds([hold]);
		mocked.findHold.mockResolvedValue(hold);
		await open({ ...held, ratingChange: null });
		mocked.vouchForMatch.mockResolvedValue({ ...held, viewerState: 'on-hold' });
		mocked.findHold.mockImplementation(async () => {
			await settle();
			matchCache.rememberHolds([{ match: held, vouched: true }]);
			return { match: held, vouched: true };
		});
		await press('This match really happened', 'Vouch for match');
		await expect.poll(() => vi.mocked(toast).mock.calls.length).toBe(1);
		await settle();
		await expect.element(line).toHaveTextContent('Rating change not available');
	});

	it('reads nothing more after a dispute, which leaves the match not rated', async () => {
		await open(rated);
		mocked.disputeMatch.mockResolvedValue({
			...disputed,
			ratingChange: undefined,
			ratingExplanation: undefined
		});
		await press('Dispute', 'Dispute match');
		await expect.element(line).toHaveTextContent('Not rated');
		await settle();
		expect(reads()).toBe(1);
	});

	it('leaves the section out when that read fails', async () => {
		await open(pending);
		mocked.confirmMatch.mockResolvedValue(answer);
		mocked.getMatch.mockRejectedValue(
			new AppError({ kind: 'server', status: 500, code: 'server', message: 'No.', fields: {} })
		);
		await press('Confirm score');
		await expect.poll(reads).toBe(2);
		await settle();
		await expect.element(section).not.toBeInTheDocument();
		await expect.element(page.getByRole('alert')).not.toBeInTheDocument();
		expect(vi.mocked(toast).mock.calls).toEqual([['Confirmed. The match now counts.']]);
	});

	it('keeps nothing from a read that finds the match no longer confirmed', async () => {
		await open(pending);
		mocked.confirmMatch.mockResolvedValue(answer);
		mocked.getMatch.mockResolvedValue({ ...disputed, ratingChange: null });
		await press('Confirm score');
		await expect.poll(reads).toBe(2);
		await settle();
		await expect.element(section).not.toBeInTheDocument();
	});
});

describe('MatchView rating read that lands late', () => {
	/** Confirms the match and leaves the read for its change out. */
	async function confirmWithReadOut() {
		const screen = await open(pending);
		const late = Promise.withResolvers<Match>();
		mocked.confirmMatch.mockResolvedValue(answer);
		mocked.getMatch.mockReturnValueOnce(late.promise);
		await press('Confirm score');
		await expect.poll(reads).toBe(2);
		return { screen, late };
	}

	it('keeps nothing once the player opened another match', async () => {
		const { screen, late } = await confirmWithReadOut();
		mocked.getMatch.mockResolvedValue(other);
		await screen.rerender({ code: B });
		await expect.element(line).toHaveTextContent('Rating change not available');
		late.resolve(rated);
		await settle();
		await expect.element(line).toHaveTextContent('Rating change not available');
		await expect.element(why).not.toBeInTheDocument();
		expect(matchCache.get(A)?.ratingChange).toBeUndefined();
		expect(matchCache.get(A)?.ratingExplanation).toBeUndefined();
	});

	it('keeps nothing after a newer action', async () => {
		const { late } = await confirmWithReadOut();
		mocked.disputeMatch.mockResolvedValue({
			...disputed,
			ratingChange: undefined,
			ratingExplanation: undefined
		});
		await press('Dispute', 'Dispute match');
		await expect.element(line).toHaveTextContent('Not rated');
		late.resolve(rated);
		await settle();
		await expect.element(line).toHaveTextContent('Not rated');
		await expect.element(why).not.toBeInTheDocument();
	});

	it('keeps nothing once another account signed in', async () => {
		const { late } = await confirmWithReadOut();
		mocked.getMatch.mockResolvedValue({ ...answer, viewerSide: 'b', ratingChange: null });
		session.apply({ status: 'signed_out' });
		session.apply({ status: 'signed_in', email: 'b@example.com' });
		session.organizers = [];
		myCode.code = KIT;
		myCode.status = 'ready';
		await expect.element(line).toHaveTextContent('Rating change not available');
		late.resolve(rated);
		await settle();
		await expect.element(line).toHaveTextContent('Rating change not available');
		await expect.element(why).not.toBeInTheDocument();
	});

	it('asks nothing when the answer itself came after another account signed in', async () => {
		await open(pending);
		const slow = Promise.withResolvers<Match>();
		mocked.confirmMatch.mockReturnValue(slow.promise);
		await press('Confirm score');
		await expect.poll(() => mocked.confirmMatch.mock.calls.length).toBe(1);
		// The same player code, so the page has no reason of its own to read again.
		session.apply({ status: 'signed_in', email: 'b@example.com' });
		await settle();
		const before = reads();
		slow.resolve(answer);
		await settle();
		expect(reads()).toBe(before);
	});
});
