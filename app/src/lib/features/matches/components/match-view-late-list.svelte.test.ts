import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import { buildCode, type Match, type MatchCode } from '#lib/domain/index.js';
import { session } from '#lib/features/auth/index.js';
import { myCode } from '#lib/features/players/index.js';
import { matchCache } from '../cache.svelte.js';
import * as services from '../services.js';
import { TAMSIN, viewerMatch } from '../testing.js';
import MatchView from './match-view.svelte';

// Every list read caches its rows when it lands, also after its page is gone, and a row has no text
// about the rating change (frontend#769). So a list that answers after the match page's own read must
// not take the page's text away, and the text must never stand beside another answer's change.
vi.mock('../services.js', async (importOriginal) => ({
	...(await importOriginal<typeof import('../services.js')>()),
	findHold: vi.fn(),
	getMatch: vi.fn()
}));
const mocked = vi.mocked(services);
vi.mock('$app/navigation', () => ({ goto: vi.fn(async () => {}), afterNavigate: vi.fn() }));

const A = buildCode('match', 'FXD00000001') as MatchCode;
const B = buildCode('match', 'FXD00000002') as MatchCode;
const WHY = 'You did better than expected, so your rating went up.';
const NONE = "We don't have a rating change to show for this match.";
const CHANGE = { delta: 0.04, provisional: false, demonstration: true };

/** A confirmed match as a list sends it: with the change, and no text. */
const row = (overrides: Partial<Match> = {}) =>
	viewerMatch(
		{ a: true, b: true, decision: 'confirm' },
		{ code: A, status: 'confirmed', ratingChange: CHANGE, ...overrides }
	);

const line = page.getByTestId('match-rating');
const why = page.getByTestId('match-rating-why');

/** Opens the match and waits until its own read has landed. */
async function open(match: Match) {
	mocked.getMatch.mockResolvedValue(match);
	const screen = await render(MatchView, { code: match.code });
	await expect.element(why).toHaveTextContent(match.ratingExplanation!);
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
afterEach(async () => {
	await cleanup();
	session.reset();
});

describe('MatchView when a list answers after its own read', () => {
	it('keeps the text beside the same change, and takes the rest from the list', async () => {
		await open(row({ ratingExplanation: WHY }));
		matchCache.rememberAll([row({ ratingChange: { ...CHANGE }, playedOn: '2026-11-13' })]);
		await expect
			.element(page.getByRole('heading', { level: 1 }))
			.toHaveTextContent('Doubles · Fri 13 Nov');
		await expect.element(line).toHaveTextContent('Rating +0.04');
		await expect.element(why).toHaveTextContent(WHY);
	});

	it('keeps the text that says there is no change', async () => {
		await open(row({ ratingChange: null, ratingExplanation: NONE }));
		matchCache.rememberAll([row({ ratingChange: null, playedOn: '2026-11-13' })]);
		await expect
			.element(page.getByRole('heading', { level: 1 }))
			.toHaveTextContent('Doubles · Fri 13 Nov');
		await expect.element(why).toHaveTextContent(NONE);
		await expect.element(line).not.toBeInTheDocument();
	});

	it.each([
		['another delta', { ratingChange: { ...CHANGE, delta: 0.02 } }, 'Rating +0.02'],
		['another provisional', { ratingChange: { ...CHANGE, provisional: true } }, 'Rating +0.04'],
		[
			'another demonstration',
			{ ratingChange: { ...CHANGE, demonstration: false } },
			'Rating +0.04'
		],
		['no change', { ratingChange: null }, 'Rating change not available'],
		['another status', { status: 'disputed' }, 'Rating +0.04']
	] as const)('drops the text beside %s', async (_what, differs, words) => {
		await open(row({ ratingExplanation: WHY }));
		matchCache.rememberAll([row(differs)]);
		await expect.element(why).not.toBeInTheDocument();
		await expect.element(line).toHaveTextContent(words);
	});

	it('drops the text that says there is no change once the list has one', async () => {
		await open(row({ ratingChange: null, ratingExplanation: NONE }));
		matchCache.rememberAll([row()]);
		await expect.element(line).toHaveTextContent('Rating +0.04');
		await expect.element(why).not.toBeInTheDocument();
	});

	it("never shows one match's text on another", async () => {
		const screen = await open(row({ ratingExplanation: WHY }));
		mocked.getMatch.mockReturnValue(new Promise(() => {}));
		matchCache.rememberAll([row({ code: B, playedOn: '2026-11-13' })]);
		await screen.rerender({ code: B });
		await expect
			.element(page.getByRole('heading', { level: 1 }))
			.toHaveTextContent('Doubles · Fri 13 Nov');
		await expect.element(line).toHaveTextContent('Rating +0.04');
		await expect.element(why).not.toBeInTheDocument();
	});
});
