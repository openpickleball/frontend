import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import type { Api, OpenComponents } from '#lib/api/index.js';
import { HighlightsView, fetchMyHighlights } from './highlights-view.svelte.js';
import HighlightsSection from './highlights.svelte';

// The matches the engine gave no chance for: compared, but never checked for upsets. The API counts
// them in `upsets.matches_left_out`, on top of the outer `matches_left_out` (frontend#799). Read
// from the API's own answer, so a dropped count shows. Made-up match and players.

type HighlightsOut = OpenComponents['schemas']['HighlightsOut'];
type MatchOut = OpenComponents['schemas']['HighlightMatchOut'];

const EMPTY_PART = { state: 'empty', minimum: 1, needed: 1 } as const;
const UPSET: MatchOut = {
	code: 'M-1',
	played_on: '2026-11-08',
	result: 'win',
	win_chance: 0.314,
	opponents: [{ code: 'P-AAAA-AAAA', display_name: 'Oren Quill' }],
	opponent_rating: 3.5,
	opponent_reliability: 60,
	provisional: false
};

/** Six matches compared, with this many of all that count left out, and not checked for upsets. */
function answer(leftOut: number, notChecked: number, won: MatchOut[] = []): HighlightsOut {
	return {
		format: 'doubles',
		matches_compared: 6,
		matches_left_out: leftOut,
		upsets: {
			...(won.length > 0 ? { state: 'ready', minimum: 1, needed: 0 } : EMPTY_PART),
			won_count: won.length,
			lost_count: 0,
			matches_left_out: notChecked,
			won,
			lost: []
		},
		best_wins: { ...EMPTY_PART, wins_count: 0, matches: [] },
		rating_gaps: [],
		demonstration: true
	};
}

const section = () => page.getByRole('region', { name: 'Highlights', exact: true });
const words = (element: Element) => element.textContent?.replace(/\s+/g, ' ').trim();
/** The last paragraph of the Upsets group: its note. */
const note = () =>
	words(
		[
			...section()
				.getByRole('group', { name: 'Upsets', exact: true })
				.element()
				.querySelectorAll('p')
		].at(-1)!
	);

async function show(dto: HighlightsOut) {
	const api = {
		open: { GET: async () => ({ data: dto, response: new Response() }) }
	} as unknown as Api;
	const view = new HighlightsView((format) => fetchMyHighlights(format, { api }));
	await view.load('P-AAAA-AAAA', 'doubles');
	await render(HighlightsSection, { view });
	await expect.element(section()).toBeVisible();
}

afterEach(async () => {
	await cleanup();
});

const NOTE =
	'An upset is a match won by a team with less than a 40% chance, going by the ratings just before it.';

describe('matches not checked for upsets', () => {
	it('counts them when there is no upset, so nothing says that all were checked', async () => {
		await show(answer(0, 6));
		expect(note()).toBe(`${NOTE} 6 matches that count weren't checked for upsets.`);
	});

	it('counts them beside the upsets, and one is a match', async () => {
		await show(answer(0, 1, [UPSET]));
		expect(note()).toBe(`${NOTE} 1 match that counts wasn't checked for upsets.`);
	});

	it('prints the number as sent, never less those the section counts', async () => {
		await show(answer(2, 5));
		expect(note()).toBe(`${NOTE} 5 matches that count weren't checked for upsets.`);
	});

	it('says nothing more when the section counts them all', async () => {
		await show(answer(2, 2));
		expect(note()).toBe(NOTE);
		expect(section().element().textContent).toContain("2 more matches that count aren't compared.");
	});
});
