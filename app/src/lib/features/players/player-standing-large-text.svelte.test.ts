import { afterEach, describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import '../../../routes/layout.css'; // eslint-disable-line boundaries/dependencies -- a layout test needs the app styles
import { GroupStandingView } from './group-standing-view.svelte.js';
import PlayerStanding from './player-standing.svelte';
import type { Rating } from './types.js';

// Where you stand with the root font size at 200% (frontend#829): the chart's height is in
// pixels and its words in rem, so at either end of the bar the marker must not touch the "0" or
// "100" under it, nor the value over it. Made-up numbers.

function rating(percentile: number): Rating {
	return {
		format: 'doubles',
		value: 3.41,
		reliability: 66,
		reliabilityLevel: 'reliable',
		established: true,
		demonstration: true,
		updatedAt: '2026-11-17T09:00:00Z',
		matchesPlayed: 31,
		lastPlayed: '2026-11-16',
		percentile
	};
}

const box = (element: Element) => element.getBoundingClientRect();
const apart = (a: DOMRect, b: DOMRect) =>
	a.bottom <= b.top || b.bottom <= a.top || a.right <= b.left || b.right <= a.left;

afterEach(() => {
	document.documentElement.style.fontSize = '';
});

describe('Where you stand at 200% text', () => {
	for (const percentile of [0, 100]) {
		it(`keeps the marker clear of every label at ${percentile}`, async () => {
			document.documentElement.style.fontSize = '200%';
			await render(PlayerStanding, {
				rating: rating(percentile),
				format: 'doubles',
				groups: new GroupStandingView()
			});
			await expect
				.poll(() => document.querySelector('[data-testid="player-standing"] svg'))
				.toBeTruthy();
			const marker = box(page.getByTestId('standing-marker').element());
			const labels = [...document.querySelectorAll('[data-testid="player-standing"] svg text')].map(
				(text) => [text.textContent?.trim(), box(text)] as const
			);
			expect(labels.map(([text]) => text)).toEqual([`${percentile}%`, '0', '100']);
			for (const [text, label] of labels) {
				expect(apart(marker, label), `the marker touches "${text}"`).toBe(true);
			}
		});
	}
});
