import { expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page, userEvent } from 'vitest/browser';
import { buildCode } from '#lib/domain/index.js';
import '../../../routes/layout.css'; // eslint-disable-line boundaries/dependencies -- a layout test needs the app styles
import RatingHistoryChart from './rating-history-chart.svelte';
import { RatingHistorySeries } from './rating-history-series.svelte.js';
import type { RatingChange } from './types.js';

// Twelve made-up live updates, one a day, newest first, each from its own match.
const items: RatingChange[] = Array.from({ length: 12 }, (_, i) => ({
	format: 'singles',
	kind: 'live_update',
	value: 3 + (12 - i) / 100,
	reliability: 50,
	established: true,
	reliabilityLevel: 'reliable',
	demonstration: true,
	recordedAt: new Date(Date.UTC(2026, 10, 20 - i, 9)).toISOString(),
	match: buildCode('match', `RVNG${String(i).padStart(7, '0')}`),
	delta: 0.01
}));

it('is one tab stop, with the arrow keys, Home and End moving between the points', async () => {
	const series = new RatingHistorySeries(async () => ({ items, count: items.length }));
	await series.load(buildCode('player', '4RWN8TQ'));
	await render(RatingHistoryChart, { series, linkMatches: true });
	const chart = page.getByTestId('rating-chart').element();
	const links = [...chart.querySelectorAll('a')];
	expect(links).toHaveLength(12);
	// Only one point is in the tab order.
	expect(links.filter((link) => link.tabIndex === 0)).toHaveLength(1);

	// Start on the one point in the tab order, then move with the keys.
	(links.find((link) => link.tabIndex === 0) as HTMLElement).focus();
	const name = () => document.activeElement?.getAttribute('aria-label');
	await userEvent.keyboard('{Home}');
	expect(name()).toBe('9 Nov 2026: 3.01, +0.01, Reliability Reliable');
	await userEvent.keyboard('{ArrowRight}');
	expect(name()).toBe('10 Nov 2026: 3.02, +0.01, Reliability Reliable');
	await userEvent.keyboard('{ArrowLeft}');
	expect(name()).toBe('9 Nov 2026: 3.01, +0.01, Reliability Reliable');
	await userEvent.keyboard('{End}');
	expect(name()).toBe('20 Nov 2026: 3.12, +0.01, Reliability Reliable');
	// The point you left is the one Tab comes back to.
	expect(links.filter((link) => link.tabIndex === 0)).toHaveLength(1);
	// A control before the plot takes focus on a backward Tab.
	document.body.prepend(Object.assign(document.createElement('button'), { textContent: 'Before' }));
	await userEvent.tab({ shift: true });
	await expect.element(page.getByRole('button', { name: 'Before' })).toHaveFocus();
	await userEvent.tab();
	expect(name()).toBe('20 Nov 2026: 3.12, +0.01, Reliability Reliable');
});
