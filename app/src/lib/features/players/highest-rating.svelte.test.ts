import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render } from 'vitest-browser-svelte';
import { page, userEvent } from 'vitest/browser';
import '../../../routes/layout.css'; // eslint-disable-line boundaries/dependencies -- a layout test needs the app styles
import HighestRating from './highest-rating.svelte';
import { NO_PEAKS, PEAKS, doublesPeaks, high, loadedPeaks } from './highest-rating-testing.js';
import { OwnInsightView } from './own-insight-view.svelte.js';
import { PROFILE_CODE } from './partner-stats-testing.js';
import { statsFailure } from './stats-testing.js';
import type { FormatGroup } from './format-pick.svelte.js';
import type { PeakRatings } from './types.js';

// "Highest rating" on Insights (frontend#365), with made-up numbers.

const NOTE =
	'A new match can take up to about a week to count here. Reliability, from 0 to 100, is how settled the rating was right after that match.';

const text = (element: Element) => element.textContent?.replace(/\s+/g, ' ').trim();
const section = () => page.getByRole('region', { name: 'Highest rating' });
const label = () => section().getByRole('button', { name: /Pilot rating/ });
/** Each line, as its label and each value under it. */
const lines = () =>
	[...section().element().querySelectorAll('dl > div')].map((group) =>
		[...group.querySelectorAll('dt, dd')].map(text)
	);

const show = async (
	value: Parameters<typeof loadedPeaks>[0],
	{ format = 'doubles' as FormatGroup, yours = false } = {}
) => render(HighestRating, { view: await loadedPeaks(value), format, yours });

/** The section after a failure, whose Try again gets `then`. */
async function failedOnce(then: () => Promise<PeakRatings | null>) {
	const fetch = vi.fn(then).mockRejectedValueOnce(statsFailure('server'));
	const view = new OwnInsightView(fetch);
	await view.load(PROFILE_CODE);
	await render(HighestRating, { view, format: 'doubles', yours: false });
	return fetch;
}

async function tryAgainByKeyboard() {
	(section().getByRole('button', { name: 'Try again' }).element() as HTMLElement).focus();
	await userEvent.keyboard('{Enter}');
}

afterEach(async () => {
	await cleanup();
	document.querySelectorAll('[data-test-title]').forEach((node) => node.remove());
	document.documentElement.style.fontSize = '';
	await page.viewport(414, 896);
});

describe('Highest rating', () => {
	it('shows both highs with rating, date and reliability, then the note', async () => {
		await show(PEAKS);
		await expect
			.element(section().getByRole('heading', { level: 2, name: 'Highest rating' }))
			.toBeVisible();
		expect(lines()).toEqual([
			[
				'Highest in the last 12 months',
				'3.46',
				'After a match on 4 Oct 2026',
				'Reliability 64 out of 100'
			],
			['Lifetime high', '3.58', 'After a match on 14 Jun 2025', 'Reliability 71 out of 100']
		]);
		await expect.element(section().getByText(NOTE)).toBeVisible();
	});

	it('shows one line when both highs are the same', async () => {
		await show(doublesPeaks({ lifetimeHigh: high() }));
		expect(lines()).toEqual([
			[
				'Lifetime high, reached in the last 12 months',
				'3.46',
				'After a match on 4 Oct 2026',
				'Reliability 64 out of 100'
			]
		]);
	});

	it('leaves a missing date out, with no word about why', async () => {
		await show(doublesPeaks({ windowPeak: high({ reachedOn: null }) }));
		expect(lines()[0]).toEqual([
			'Highest in the last 12 months',
			'3.46',
			'Reliability 64 out of 100'
		]);
	});

	it('says so when no match in the window counts, beside the lifetime high', async () => {
		await show(doublesPeaks({ windowPeak: null }));
		expect(lines()).toEqual([
			['Highest in the last 12 months', 'No match from the last 12 months counts here yet.'],
			['Lifetime high', '3.58', 'After a match on 14 Jun 2025', 'Reliability 71 out of 100']
		]);
		await expect.element(section().getByText(NOTE)).toBeVisible();
	});

	it.each([
		['a format with no high', PEAKS, 'singles', 'Singles'],
		['no high at all', NO_PEAKS, 'doubles', 'Doubles']
	] as const)('says what %s needs, with no label and no note', async (_, peaks, format, name) => {
		await show(peaks, { format, yours: true });
		await expect
			.element(
				section().getByText(
					`No highest ${name} rating yet. It needs a match that leaves the reliability at 60 or more. A new match can take up to about a week to count here.`,
					{ exact: true }
				)
			)
			.toBeVisible();
		expect(lines()).toEqual([]);
		expect(label().elements()).toHaveLength(0);
		expect(section().element().textContent).not.toMatch(/0\.00|how settled|your/i);
	});

	it('follows the picked format with no new read', async () => {
		const fetch = vi.fn(async () => PEAKS);
		const view = new OwnInsightView(fetch);
		await view.load(PROFILE_CODE);
		const { rerender } = await render(HighestRating, { view, format: 'doubles', yours: false });
		await expect.element(section().getByText('3.46')).toBeVisible();
		await rerender({ format: 'singles' });
		await expect.element(section().getByText(/^No highest Singles rating yet/)).toBeVisible();
		expect(fetch).toHaveBeenCalledTimes(1);
	});

	it('has no label when the backend says it is no demonstration', async () => {
		const official = high({ demonstration: false });
		await show(doublesPeaks({ windowPeak: official, lifetimeHigh: official }));
		await expect.element(section().getByText('3.46')).toBeVisible();
		expect(label().elements()).toHaveLength(0);
	});

	it('has one label with a demonstration', async () => {
		await show(PEAKS);
		await expect.element(label()).toBeVisible();
		expect(label().elements()).toHaveLength(1);
	});

	it.each([null, 'idle'])('is left out, with no word about why: %s', async (value) => {
		const screen =
			value === 'idle'
				? await render(HighestRating, {
						view: new OwnInsightView<PeakRatings>(async () => PEAKS),
						format: 'doubles',
						yours: false
					})
				: await show(null);
		expect(screen.container.textContent?.trim()).toBe('');
	});

	it('says so while it loads again', async () => {
		await show('loading');
		await expect
			.element(section().getByRole('status'))
			.toHaveTextContent('Loading highest rating…');
	});

	it('shows a failure, and puts focus on the section once Try again settles', async () => {
		const fetch = await failedOnce(async () => PEAKS);
		await expect.element(section().getByText("Highest rating didn't load.")).toBeVisible();
		expect(label().elements()).toHaveLength(0);
		await tryAgainByKeyboard();
		await expect.element(section().getByText('3.46')).toBeVisible();
		await expect.poll(() => document.activeElement).toBe(section().element());
		expect(fetch).toHaveBeenCalledTimes(2);
	});

	it('puts focus on the page title when Try again gets a 404', async () => {
		const title = document.createElement('h1');
		title.tabIndex = -1;
		title.dataset.testTitle = '';
		title.textContent = 'Tamsin Vale';
		document.body.prepend(title);
		await failedOnce(async () => null);
		await tryAgainByKeyboard();
		await expect.element(section()).not.toBeInTheDocument();
		await expect.poll(() => document.activeElement).toBe(title);
	});

	it('says when the player is offline', async () => {
		await show(statsFailure('network'));
		await expect
			.element(section().getByText(/Highest rating needs a connection\. Check it/))
			.toBeVisible();
	});

	it('is one column on a phone and two from md, and fits 320px at 200% text', async () => {
		const lefts = () =>
			[...section().element().querySelectorAll('dl > div')].map(
				(one) => one.getBoundingClientRect().left
			);
		await page.viewport(800, 800);
		await show(PEAKS);
		await expect.element(section().getByText('3.46')).toBeVisible();
		expect(lefts()[1]).toBeGreaterThan(lefts()[0]);
		await page.viewport(320, 800);
		document.documentElement.style.fontSize = '200%';
		await expect.poll(() => lefts()[1]).toBe(lefts()[0]);
		expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(
			document.documentElement.clientWidth
		);
	});
});
