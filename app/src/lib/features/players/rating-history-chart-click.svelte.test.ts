import { expect, it, onTestFinished } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page, userEvent } from 'vitest/browser';
import { buildCode } from '#lib/domain/index.js';
import '../../../routes/layout.css'; // eslint-disable-line boundaries/dependencies -- a layout test needs the app styles
import RatingHistoryChart from './rating-history-chart.svelte';
import { RatingHistorySeries } from './rating-history-series.svelte.js';
import type { RatingChange } from './types.js';

const FIRST = buildCode('match', 'CPCK0000001');
const SECOND = buildCode('match', 'CPCK0000002');

// Two made-up live updates recorded at the same moment with the same rating, from two matches, so
// their points sit exactly on top of each other. Newest first, as the backend sends them.
const change = (delta: number, match: string): RatingChange => ({
	format: 'singles',
	kind: 'live_update',
	value: 3.05,
	reliability: 50,
	importedReliability: null,
	established: true,
	reliabilityLevel: 'reliable',
	demonstration: true,
	recordedAt: '2026-11-14T09:00:00Z',
	match,
	delta
});

it('opens the match of the point the tooltip shows', async () => {
	const items = [change(0.02, SECOND), change(0.01, FIRST)];
	const series = new RatingHistorySeries(async () => ({ items, count: items.length }));
	await series.load(buildCode('player', '4RWN8TQ'));
	await render(RatingHistoryChart, { series, linkMatches: true, variant: 'tab' });

	// Note where each click would go instead of going there.
	const opened: string[] = [];
	const stop = (event: MouseEvent) => {
		const link = event.composedPath().find((node) => node instanceof SVGAElement);
		if (link) opened.push((link as SVGAElement).getAttribute('href') ?? '');
		event.preventDefault();
	};
	window.addEventListener('click', stop, true);
	onTestFinished(() => window.removeEventListener('click', stop, true));

	const group = page.getByTestId('rating-chart').getByRole('group');
	const svg = group.element() as SVGSVGElement;
	const box = svg.getBoundingClientRect();
	const dot = svg.querySelector('circle[r="4"]')!.getBoundingClientRect();
	const position = { x: dot.x - box.x + dot.width / 2, y: dot.y - box.y + dot.height / 2 };
	await userEvent.hover(group, { position });
	const tip = page.getByTestId('chart-tooltip');
	await expect.element(tip).toBeVisible();
	const shown = tip.element().textContent?.includes('+0.01') ? FIRST : SECOND;
	await userEvent.click(group, { position });
	expect(opened.at(-1)).toBe(`/matches/${shown}`);
});
