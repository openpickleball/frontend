import { expect, it, onTestFinished } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page, userEvent } from 'vitest/browser';
import { buildCode } from '#lib/domain/index.js';
import '../../../routes/layout.css'; // eslint-disable-line boundaries/dependencies -- a layout test needs the app styles
import RatingHistoryChart from './rating-history-chart.svelte';
import { RatingHistorySeries } from './rating-history-series.svelte.js';
import type { RatingChange } from './types.js';

// Two made-up live updates, newest first, each from its own match.
const items: RatingChange[] = [2, 1].map((i) => ({
	format: 'singles',
	kind: 'live_update',
	value: 3 + i / 10,
	reliability: 50,
	importedReliability: null,
	established: true,
	reliabilityLevel: 'reliable',
	demonstration: true,
	recordedAt: new Date(Date.UTC(2026, 10, 10 + i, 9)).toISOString(),
	match: buildCode('match', `FCSP000000${i}`),
	delta: 0.1
}));

it('puts no focus on a link hidden from screen readers when the plot is clicked', async () => {
	const series = new RatingHistorySeries(async () => ({ items, count: items.length }));
	await series.load(buildCode('player', '4RWN8TQ'));
	await render(RatingHistoryChart, { series, linkMatches: true, variant: 'tab' });
	const stop = (event: MouseEvent) => event.preventDefault();
	window.addEventListener('click', stop, true);
	onTestFinished(() => window.removeEventListener('click', stop, true));

	const group = page.getByTestId('rating-chart').getByRole('group');
	const svg = group.element() as SVGSVGElement;
	const box = svg.getBoundingClientRect();
	const dot = svg.querySelector('circle[r="4"]')!.getBoundingClientRect();
	const position = { x: dot.x - box.x + dot.width / 2, y: dot.y - box.y + dot.height / 2 };
	await userEvent.hover(group, { position });
	await userEvent.click(group, { position });
	expect(document.activeElement?.closest('[aria-hidden="true"]')).toBeNull();
});
