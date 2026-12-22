import { afterEach, expect, it } from 'vitest';
import { cleanup, render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import HowYouPlay from './how-you-play.svelte';
import { InsightsSummaryView } from './insights-summary.svelte.js';

// Streaks with more matches than marks and no win (frontend#789): there is no best run, so no line
// may say that it can be older. Made-up matches.

afterEach(async () => {
	await cleanup();
});

it('says nothing about a best run with 11 losses and no win', async () => {
	const part = { state: 'ready', minimum: 5, needed: 0, won: 0, lost: 11, share: 0 } as const;
	const view = new InsightsSummaryView(async () => ({
		format: 'doubles',
		matches: Array.from({ length: 11 }, (_, index) => ({
			code: `M-${index + 1}`,
			playedOn: `2026-10-${10 + index}`,
			result: 'loss' as const,
			pointsWon: 9,
			pointsLost: 11
		})),
		closeGames: part,
		points: { ...part, won: 99, lost: 121, share: 0.45 },
		streaks: {
			state: 'ready',
			minimum: 3,
			needed: 0,
			currentResult: 'loss',
			currentLength: 11,
			bestWin: 0
		},
		variety: { state: 'ready', minimum: 3, needed: 0, partners: 3, opponents: 5 }
	}));
	await view.load('P-AAAA-AAAA', 'doubles');
	await render(HowYouPlay, { view });
	const streaks = page.getByRole('group', { name: 'Streaks', exact: true });
	await expect.element(streaks).toBeInTheDocument();
	const said = [...streaks.element().querySelectorAll('p')].map((text) => text.textContent?.trim());
	expect(said).toEqual(['You have no Doubles wins yet.', 'Your latest 10 matches, oldest first.']);
});
