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
	match: buildCode('match', `NTVE000000${i}`),
	delta: 0.1
}));

type Seen = { type: string; href: string | null; trusted: boolean; newTab: boolean };

// The click that opens a link in a new tab is Cmd on a Mac and Ctrl elsewhere. On a Mac, Ctrl-click
// is a right-click: the browser sends a context menu and no click at all.
const isMac = /Mac/.test(navigator.platform);
const newTabModifier = isMac ? 'Meta' : 'Control';

it('gives the pointer a real link for the point it shows, for every way of opening it', async () => {
	const series = new RatingHistorySeries(async () => ({ items, count: items.length }));
	await series.load(buildCode('player', '4RWN8TQ'));
	await render(RatingHistoryChart, { series, linkMatches: true, variant: 'tab' });

	// Note each click that reaches a link instead of following it.
	const seen: Seen[] = [];
	const note = (event: MouseEvent) => {
		const anchor = event
			.composedPath()
			.find(
				(node): node is Element => node instanceof Element && node.tagName.toLowerCase() === 'a'
			);
		if (anchor) {
			seen.push({
				type: event.type,
				href: anchor.getAttribute('href'),
				trusted: event.isTrusted,
				newTab: isMac ? event.metaKey : event.ctrlKey
			});
		}
		event.preventDefault();
	};
	window.addEventListener('click', note, true);
	window.addEventListener('auxclick', note, true);
	onTestFinished(() => {
		window.removeEventListener('click', note, true);
		window.removeEventListener('auxclick', note, true);
	});

	// Point at the middle point.
	const group = page.getByTestId('rating-chart').getByRole('group');
	const svg = group.element() as SVGSVGElement;
	const box = svg.getBoundingClientRect();
	const dot = svg.querySelectorAll('circle[r="4"]')[1].getBoundingClientRect();
	const position = { x: dot.x - box.x + dot.width / 2, y: dot.y - box.y + dot.height / 2 };
	await userEvent.hover(group, { position });
	const href = `/matches/${buildCode('match', 'NTVE0000002')}`;

	// Cmd-click (Ctrl-click off a Mac): the browser's own click on a link, so it may open a tab.
	await userEvent.click(group, { position, modifiers: [newTabModifier] });
	expect(seen).toEqual([{ type: 'click', href, trusted: true, newTab: true }]);

	// Middle-click: the browser's own auxclick on the same link.
	seen.length = 0;
	await userEvent.click(group, { position, button: 'middle' });
	expect(seen).toContainEqual({ type: 'auxclick', href, trusted: true, newTab: false });
});
