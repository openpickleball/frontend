/**
 * The label over matches once the pilot is open (frontend#911). Beside changes to your own rating it
 * says "your". On a player's profile it says what the label means for any player (frontend#921).
 * Made-up matches.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import type { Match } from '#lib/domain/index.js';
import { session } from '#lib/features/auth/index.js';
import { myCode } from '#lib/features/players/index.js';
import { PILOT_ANY, PILOT_OWN, labelSays } from '#lib/ui/demonstration-badge/testing.js';
import { matchCache } from '../cache.svelte.js';
import { PlayerMatchFeed } from '../player-feed.svelte.js';
import * as services from '../services.js';
import { TAMSIN, viewerMatch } from '../testing.js';
import HistoryView from './history-view.svelte';
import MatchRatingChange from './match-rating-change.svelte';
import PlayerMatches from './player-matches.svelte';

vi.mock('#lib/pilot.js', () => ({ PILOT_OPEN: true }));
vi.mock('../services.js', async (importOriginal) => ({
	...(await importOriginal<typeof import('../services.js')>()),
	listMyMatches: vi.fn(),
	listMyVoidDisputes: vi.fn(async () => ({ items: [], count: 0 }))
}));
vi.mock('$app/navigation', () => ({ goto: vi.fn(async () => {}), snapshot: vi.fn() }));

const match = (demonstration = true): Match =>
	viewerMatch(
		{ a: true, b: true, decision: 'confirm' },
		{
			status: 'confirmed',
			viewerState: 'confirmed',
			ratingChange: { delta: 0.04, provisional: false, demonstration }
		}
	);

beforeEach(() => {
	matchCache.reset();
	session.apply({ status: 'signed_in', email: 'player@example.com' });
	myCode.code = TAMSIN;
	myCode.status = 'ready';
});
afterEach(() => {
	myCode.reset();
	session.reset();
});

describe('the label over matches with the pilot open', () => {
	it('is on Recent matches', async () => {
		const feed = new PlayerMatchFeed(async () => ({ items: [match()], count: 1 }));
		await feed.load(TAMSIN);
		await render(PlayerMatches, {
			feed,
			player: TAMSIN,
			name: 'Tamsin Vale',
			cap: 5,
			allHref: '/matches',
			linkRows: true
		});
		expect(await labelSays('Recent matches')).toBe(PILOT_OWN);
	});

	it("does not say your on another player's profile, or on your own as others see it", async () => {
		const feed = new PlayerMatchFeed(async () => ({
			items: [{ ...match(), viewerSide: null, viewerState: null }],
			count: 1
		}));
		await feed.load(TAMSIN);
		await render(PlayerMatches, { feed, player: TAMSIN, name: 'Tamsin Vale' });
		expect(await labelSays('Matches')).toBe(PILOT_ANY);
	});

	it('is on Your matches', async () => {
		matchCache.setOwnerSource(() => myCode.code);
		vi.mocked(services.listMyMatches).mockImplementation(async (_states, _offset, options) => {
			options?.cache?.remember(match());
			return { items: [match()], count: 1 };
		});
		await render(HistoryView, { page: 1 });
		expect(await labelSays('Your matches')).toBe(PILOT_OWN);
	});

	it("is on a match's Your rating, only for a change the backend calls a demonstration", async () => {
		const { rerender } = await render(MatchRatingChange, { match: match() });
		expect(await labelSays('Your rating')).toBe(PILOT_OWN);
		await rerender({ match: match(false) });
		await expect.element(page.getByTestId('match-rating')).toHaveTextContent('Rating +0.04');
		expect(document.body.textContent).not.toMatch(/pilot|demonstration/i);
	});
});
