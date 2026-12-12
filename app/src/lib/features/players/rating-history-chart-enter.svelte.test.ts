import { expect, it, onTestFinished } from 'vitest';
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
	reliability: 50,
	importedReliability: null,
	established: true,
	reliabilityLevel: 'reliable',
	demonstration: true,
	recordedAt: new Date(Date.UTC(2026, 10, 10 + i, 9)).toISOString(),
	match: buildCode('match', `ENTR000000${i}`),
	delta: 0.1
}));

it('opens the focused point natively on Enter, and moves no hover', async () => {
	const series = new RatingHistorySeries(async () => ({ items, count: items.length }));
	await series.load(buildCode('player', '4RWN8TQ'));
	await render(RatingHistoryChart, { series, linkMatches: true, variant: 'tab' });

	// Note each click that reaches a link instead of following it.
	const opened: { href: string | null; trusted: boolean }[] = [];
	const stop = (event: MouseEvent) => {
		const link = event.composedPath().find((node) => node instanceof Element && node.closest('a'));
		const anchor = link instanceof Element ? link.closest('a') : null;
		if (anchor) opened.push({ href: anchor.getAttribute('href'), trusted: event.isTrusted });
		event.preventDefault();
	};
	window.addEventListener('click', stop, true);
	onTestFinished(() => window.removeEventListener('click', stop, true));

	// The newest point is the tab stop. Enter on it opens its match, once, as the link itself.
	const newest = page.getByRole('link', { name: '13 Nov 2026: 3.30, +0.10' });
	(newest.element() as HTMLElement).focus();
	await userEvent.keyboard('{Enter}');
	expect(opened).toEqual([
		{ href: `/matches/${buildCode('match', 'ENTR0000003')}`, trusted: true }
	]);

	// The pointer never came near the chart, so once focus leaves there is no tooltip.
	(page.getByRole('radio', { name: 'Chart' }).element() as HTMLElement).focus();
	await expect.element(page.getByTestId('chart-tooltip')).not.toBeInTheDocument();
});
