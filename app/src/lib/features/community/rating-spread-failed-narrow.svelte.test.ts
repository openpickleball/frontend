import { afterEach, beforeEach, expect, it } from 'vitest';
import { cleanup, render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import '../../../routes/layout.css'; // eslint-disable-line boundaries/dependencies -- a layout test needs the app styles
import { AppError } from '#lib/api/index.js';
import { session } from '#lib/features/auth/index.js';
import { COMMUNITY_INSIGHTS } from '#lib/mocks/community.js';
import RatingSpreadSection from './rating-spread.svelte';
import { toRatingSpreads } from './rating-spread.js';

// A failed read on "How ratings are spread" keeps the section inside a 320px phone at 200% text
// (frontend#792): the failure's text and button stay in the column, and so does the chart under it.
// A made-up player.

const failure = (kind: AppError['kind']) =>
	new AppError({ kind, status: 500, code: 'x', message: 'x', fields: {} });
const spreads = async () => toRatingSpreads(COMMUNITY_INSIGHTS);

beforeEach(() => {
	document.documentElement.style.fontSize = '200%';
	document.body.style.margin = '0';
	// The page column on a 320px phone.
	document.body.style.width = '280px';
	document.body.classList.add('font-body');
	session.apply({ status: 'signed_in', email: 'quill@example.com' });
});

afterEach(async () => {
	await cleanup();
	session.reset();
	document.body.removeAttribute('style');
	document.body.classList.remove('font-body');
	document.documentElement.style.fontSize = '';
});

/** What reaches past the column, each with by how many pixels. */
function past(section: Element) {
	const edge = document.body.getBoundingClientRect().right;
	return [...section.querySelectorAll('*')]
		.filter((element) => !element.closest('svg, .sr-only, [data-slot="table-container"]'))
		.map((element) => ({ element, by: element.getBoundingClientRect().right - edge }))
		.filter(({ by }) => by > 0.5)
		.map(({ element, by }) => `${element.tagName} ${element.textContent?.trim()} +${by}`);
}

it.each([
	['your ratings', 'server', "Your rating didn't load, so the chart can't show where you are."],
	['your ratings', 'network', "You're offline."],
	['the charts', 'server', "How ratings are spread didn't load."],
	['the charts', 'network', "You're offline."]
] as const)('keeps a failure of %s in the column (%s)', async (what, kind, title) => {
	const fail = () => Promise.reject(failure(kind));
	const charts = what === 'the charts';
	await render(RatingSpreadSection, {
		format: 'doubles',
		fetch: charts ? fail : spreads,
		readCode: async () => 'P-4RWN-8TQ',
		readRatings: charts ? async () => null : fail
	});
	const section = page.getByRole('region', { name: 'How ratings are spread' });
	await expect.element(section.getByText(title, { exact: true })).toBeVisible();
	await expect.element(section.getByRole('button', { name: 'Try again' })).toBeVisible();
	await expect
		.poll(() => section.getByTestId('rating-spread').elements().length)
		.toBe(charts ? 0 : 1);
	// Measure the app's font, not the fallback: Instrument Sans swaps in when it loads.
	await document.fonts.load('400 1em "Instrument Sans"');
	await document.fonts.load('600 1em "Instrument Sans"');
	await document.fonts.ready;
	expect(document.fonts.check('600 1em "Instrument Sans"')).toBe(true);
	expect(getComputedStyle(section.element()).fontFamily).toMatch(/^"?Instrument Sans/);
	expect(past(section.element())).toEqual([]);
});
