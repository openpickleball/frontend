import { expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page, userEvent } from 'vitest/browser';
import { buildCode } from '#lib/domain/index.js';
import '../../../routes/layout.css'; // eslint-disable-line boundaries/dependencies -- a layout test needs the app styles
import RatingHistoryChart from './rating-history-chart.svelte';
import { RatingHistorySeries } from './rating-history-series.svelte.js';
import type { RatingChange } from './types.js';

// Three made-up live updates, newest first, each from its own match.
const items: RatingChange[] = [3, 2, 1].map((i) => ({
	format: 'singles',
	kind: 'live_update',
	value: 3 + i / 10,
	reliability: 50 + i,
	importedReliability: null,
	established: true,
	reliabilityLevel: 'reliable',
	demonstration: true,
	recordedAt: new Date(Date.UTC(2026, 10, 10 + i, 9)).toISOString(),
	match: buildCode('match', `RNGG${String(i).padStart(7, '0')}`),
	delta: 0.1
}));

it('keeps the focus ring and the tooltip on the focused point while the pointer moves', async () => {
	const series = new RatingHistorySeries(async () => ({ items, count: items.length }));
	await series.load(buildCode('player', '4RWN8TQ'));
	await render(RatingHistoryChart, { series, linkMatches: true, variant: 'tab' });
	const svg = page.getByTestId('rating-chart').element().querySelector('svg') as SVGSVGElement;
	const dots = [...svg.querySelectorAll('circle[r="4"]')];
	const cx = (circle: Element) => circle.getAttribute('cx');

	// Focus the oldest point by keyboard.
	(svg.querySelector('a[tabindex="0"]') as HTMLElement).focus();
	await userEvent.keyboard('{Home}');
	const focusedX = cx(dots[0]);
	expect(cx(svg.querySelector('circle[r="9"]')!)).toBe(focusedX);

	// Move the pointer over the newest point.
	const box = svg.getBoundingClientRect();
	const last = dots[2].getBoundingClientRect();
	await userEvent.hover(page.getByTestId('rating-chart').getByRole('group'), {
		position: { x: last.x - box.x + 4, y: last.y - box.y + 4 }
	});

	// The ring stays on the focused point, and the tooltip speaks for it.
	const rings = [...svg.querySelectorAll('circle[r="9"]')];
	expect(rings.map(cx)).toContain(focusedX);
	const tip = page.getByTestId('chart-tooltip');
	await expect.element(tip).toBeVisible();
	expect(tip.element().textContent).toContain('11 Nov 2026');
});
