import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import { FULL, gapsOf } from './highlights-testing.js';
import { HighlightsView } from './highlights-view.svelte.js';
import HighlightsSection from './highlights.svelte';
import type { RatingGap } from './types.js';

// What unlocks a bar in "Results by opponent strength" (frontend#799), when no group has one yet.
// A group with enough matches and no winner in any has none, so the line about the bar must not
// promise one then. Made-up matches.

const group = () =>
	page
		.getByRole('region', { name: 'Highlights', exact: true })
		.getByRole('group', { name: 'Results by opponent strength', exact: true });
const words = (element: Element) => element.textContent?.replace(/\s+/g, ' ').trim();

/** Each paragraph of the unlock text, then of the list of groups. */
async function show(matchesCompared: number, gaps: Partial<Record<string, Partial<RatingGap>>>) {
	const answer = { ...FULL, matchesCompared, ratingGaps: gapsOf(gaps) };
	const view = new HighlightsView(async () => answer);
	await view.load('P-AAAA-AAAA', 'doubles');
	await render(HighlightsSection, { view });
	await expect.element(group()).toBeVisible();
	return {
		unlock: [...group().getByTestId('chart-unlock').element().querySelectorAll('p')].map(words),
		listed: [...group().element().querySelectorAll('li p:last-child')].map(words)
	};
}

afterEach(async () => {
	await cleanup();
});

describe('when no group has a bar', () => {
	it('promises none after 5 matches beside a group that has 5 and no winner', async () => {
		const { unlock, listed } = await show(5, {
			higher: { state: 'ready', needed: 0, matchesCount: 5, won: 0, lost: 0, share: null }
		});
		expect(listed).toContain('5 matches, none with a winner.');
		expect(unlock).toEqual(['You have 5 Doubles matches we can compare.']);
	});

	it('says that the matches must be in one group, with enough of them spread thin', async () => {
		const few = { state: 'sparse', needed: 2, matchesCount: 3, won: 2, lost: 1 } as const;
		const { unlock } = await show(12, { lower: few, even: few, higher: few, much_higher: few });
		expect(unlock).toEqual([
			'You have 12 Doubles matches we can compare.',
			'A group gets a bar after 5 matches in it.'
		]);
	});
});
