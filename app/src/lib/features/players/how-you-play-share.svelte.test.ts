import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cleanup, render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import '../../../routes/layout.css'; // eslint-disable-line boundaries/dependencies -- a layout test needs the app styles
import type { MatchFormat } from '#lib/domain/index.js';
import HowYouPlay from './how-you-play.svelte';
import { InsightsSummaryView } from './insights-summary.svelte.js';
import type { InsightsSummary, Streaks, WonAndLost } from './types.js';

// The share buttons in "How you play" (frontend#805). Made-up matches, codes and names.

const PLAYER = 'P-AAAA-AAAA';
const RILEY = { name: 'Riley Marsh' };

const counts = (more: Partial<WonAndLost>): WonAndLost => ({
	state: 'ready',
	minimum: 5,
	needed: 0,
	won: 5,
	lost: 3,
	share: 5 / 8,
	...more
});

function summary({
	format = 'doubles',
	closeGames = {},
	streaks = {}
}: {
	format?: MatchFormat;
	closeGames?: Partial<WonAndLost>;
	streaks?: Partial<Streaks>;
}): InsightsSummary {
	return {
		format,
		matches: [1, 2, 3, 4, 5].map((day) => ({
			code: `M-${day}`,
			playedOn: `2026-10-0${day}`,
			result: 'win',
			pointsWon: 11,
			pointsLost: 9
		})),
		closeGames: counts(closeGames),
		points: counts({ won: 55, lost: 45, share: 0.55 }),
		streaks: {
			state: 'ready',
			minimum: 3,
			needed: 0,
			currentResult: 'win',
			currentLength: 3,
			bestWin: 3,
			...streaks
		},
		variety: { state: 'ready', minimum: 3, needed: 0, partners: 3, opponents: 5 }
	};
}

async function show(answer: InsightsSummary, sharer?: { name: string | null }) {
	const view = new InsightsSummaryView(async () => answer);
	await view.load(PLAYER, answer.format);
	await render(HowYouPlay, { view, sharer });
	await expect.element(group('Close games')).toBeVisible();
}

const group = (name: string) => page.getByRole('group', { name, exact: true });
const closeGames = () => group('Close games').getByRole('button', { name: /^Share/ });
const streaks = () => group('Streaks').getByRole('button', { name: /^Share/ });

beforeEach(() => {
	document.body.style.margin = '0';
	document.body.style.width = '288px';
});

afterEach(async () => {
	await cleanup();
	document.body.removeAttribute('style');
});

describe('the share buttons in How you play', () => {
	it('are on Close games and Streaks, and nowhere else, for a player who may share', async () => {
		await show(summary({}), RILEY);
		await expect.element(closeGames()).toHaveAccessibleName('Share your close games');
		await expect.element(streaks()).toHaveAccessibleName('Share your best run');
		expect(page.getByRole('button', { name: /^Share/ }).elements()).toHaveLength(2);
	});

	it('are not there for a player who may not', async () => {
		await show(summary({}));
		expect(page.getByRole('button', { name: /^Share/ }).elements()).toHaveLength(0);
	});

	it('leave Close games out below the number the backend asks for', async () => {
		await show(summary({ closeGames: { state: 'sparse', needed: 1, won: 2, lost: 2 } }), RILEY);
		expect(closeGames().elements()).toHaveLength(0);
		expect(streaks().elements()).toHaveLength(1);
	});

	it('are there for close games with none won', async () => {
		await show(summary({ closeGames: { won: 0, lost: 5, share: 0 } }), RILEY);
		await closeGames().click();
		await expect
			.element(page.getByTestId('share-card'))
			.toHaveAccessibleName('Doubles. 0 of 5 close games won. openpb.org');
	});

	it('leave the best run out below 3 wins, whatever the latest run is', async () => {
		await show(
			summary({ streaks: { bestWin: 2, currentResult: 'loss', currentLength: 3 } }),
			RILEY
		);
		expect(streaks().elements()).toHaveLength(0);
		expect(closeGames().elements()).toHaveLength(1);
	});

	it('open the best run, never the latest, in the picked format', async () => {
		await show(
			summary({
				format: 'singles',
				streaks: { bestWin: 6, currentResult: 'loss', currentLength: 4 }
			}),
			RILEY
		);
		await streaks().click();
		await expect.element(page.getByRole('dialog', { name: 'Share your best run' })).toBeVisible();
		await expect
			.element(page.getByTestId('share-card'))
			.toHaveAccessibleName('Best Singles run. 6 wins in a row. openpb.org');
		await page.getByRole('switch', { name: 'Show my name' }).click();
		await expect.element(page.getByTestId('share-card')).toHaveAccessibleName(/^Riley Marsh\. /);
	});

	it('are 44px, stay in the column, cover no link, and leave the groups their height', async () => {
		const heights = () =>
			['Close games', 'Streaks'].map(
				(name) => group(name).element().getBoundingClientRect().height
			);
		await show(summary({}));
		const without = heights();
		await cleanup();
		await show(summary({}), RILEY);
		expect(heights()).toEqual(without);
		for (const [button, name] of [
			[closeGames(), 'Close games'],
			[streaks(), 'Streaks']
		] as const) {
			const box = button.element().getBoundingClientRect();
			expect([box.width, box.height]).toEqual([44, 44]);
			expect(box.right).toBeLessThanOrEqual(288);
			for (const other of document.querySelectorAll('a, summary, h3')) {
				const { left, right, top, bottom } = other.getBoundingClientRect();
				const apart =
					right <= box.left || left >= box.right || bottom <= box.top || top >= box.bottom;
				expect(apart, `${name}: ${other.textContent?.trim()}`).toBe(true);
			}
		}
	});
});
