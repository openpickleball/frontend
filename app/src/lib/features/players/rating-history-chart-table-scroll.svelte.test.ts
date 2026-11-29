import { expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page, userEvent } from 'vitest/browser';
import { buildCode } from '#lib/domain/index.js';
import '../../../routes/layout.css'; // eslint-disable-line boundaries/dependencies -- a layout test needs the app styles
import RatingHistoryChart from './rating-history-chart.svelte';
import { RatingHistorySeries } from './rating-history-series.svelte.js';

// At 320px the table is wider than its column and scrolls sideways in its box. On another
// player's profile it has no links, so the box itself must take focus for the arrow keys.
it('lets the keyboard reach and scroll a table wider than a 320px column', async () => {
	await page.viewport(320, 800);
	const series = new RatingHistorySeries(async () => ({
		items: [
			{
				format: 'singles',
				kind: 'live_update',
				value: 3.05,
				reliability: 72,
				importedReliability: 30,
				established: true,
				provisional: false,
				demonstration: true,
				recordedAt: '2026-11-15T09:00:00Z',
				match: buildCode('match', 'D9PW5KXE7RM'),
				delta: 0.03
			}
		],
		count: 1
	}));
	await series.load(buildCode('player', '9HJD3XK'));
	await render(RatingHistoryChart, { series, linkMatches: false, variant: 'profile' });
	await page.getByRole('button', { name: 'Show as table' }).click();
	const box = page.getByRole('region', { name: 'Singles rating history table' });
	await expect.element(box).toBeVisible();
	const element = box.element() as HTMLElement;
	expect(element.scrollWidth).toBeGreaterThan(element.clientWidth);
	// The table sits above the toggle, so Shift+Tab goes back to it.
	await userEvent.tab({ shift: true });
	await expect.element(box).toHaveFocus();
});
