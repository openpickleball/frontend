import { afterEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page, userEvent } from 'vitest/browser';
import '../../../routes/layout.css'; // eslint-disable-line boundaries/dependencies -- a layout test needs the app styles
import FrequentOpponentsSection from './frequent-opponents.svelte';
import {
	EMPTY,
	KIT,
	OPPONENTS,
	OREN,
	SPARSE,
	loadedOpponents,
	manyOpponents,
	met
} from './frequent-opponents-testing.js';
import { FrequentOpponentsView } from './frequent-opponents.svelte.js';
import { VIEWER_CODE, winLoss } from './partner-stats-testing.js';
import { statsFailure } from './stats-testing.js';
import type { FrequentOpponents } from './types.js';

// "Opponents you meet most" on your own Insights, with made-up players and records.

const text = (element: Element) => element.textContent?.replace(/\s+/g, ' ').trim();
const section = () => page.getByRole('region', { name: 'Opponents you meet most' });
const rows = () => section().getByRole('listitem');
const LEFT_OUT = 'Pending, disputed, voided and on hold matches are left out.';

const show = async (value: Parameters<typeof loadedOpponents>[0], format?: 'singles' | 'doubles') =>
	render(FrequentOpponentsSection, {
		view: await loadedOpponents(value),
		format: format ?? 'doubles'
	});

/** The section after a failure, whose Try again gets `then`. */
async function failedOnce(then: () => Promise<FrequentOpponents | null>) {
	const fetch = vi.fn(then).mockRejectedValueOnce(statsFailure('server'));
	const view = new FrequentOpponentsView(fetch);
	await view.load(VIEWER_CODE);
	await render(FrequentOpponentsSection, { view, format: 'doubles' });
	return fetch;
}

async function tryAgainByKeyboard() {
	(section().getByRole('button', { name: 'Try again' }).element() as HTMLElement).focus();
	await userEvent.keyboard('{Enter}');
}

afterEach(() => {
	document.querySelectorAll('[data-test-title]').forEach((node) => node.remove());
});

describe('FrequentOpponents', () => {
	it('shows a row per opponent, in the order sent, with the figures as sent', async () => {
		await show(OPPONENTS);
		await expect
			.element(section().getByRole('heading', { level: 2, name: 'Opponents you meet most' }))
			.toBeVisible();
		expect(rows().elements().map(text)).toEqual([
			'KA Kit Ashdown 3 in Doubles, 1 in Singles. Last met 8 Jun 2026. Played 4 Won 1 Lost 2',
			'OQ Oren Quill All in Doubles. Last met 30 Nov 2025. Played 3 Won 2 Lost 1',
			'IP Inactive player Opponents whose accounts are no longer active, counted together. Played 5 Won 3 Lost 2'
		]);
		await expect
			.element(
				section().getByText(
					'Singles and doubles are counted together. Pick a player to compare your record.'
				)
			)
			.toBeVisible();
		await expect.element(section().getByText(LEFT_OUT)).toBeVisible();
	});

	it('links each opponent to Compare, and the merged item to nothing', async () => {
		await show(OPPONENTS);
		await expect
			.element(section().getByRole('link', { name: /^Kit Ashdown/ }))
			.toHaveAttribute('href', `/players/${KIT}/compare`);
		await expect
			.element(section().getByRole('link', { name: /^Oren Quill/ }))
			.toHaveAttribute('href', `/players/${OREN}/compare`);
		expect(section().getByRole('link').elements()).toHaveLength(2);
	});

	it('links in the picked format only to an opponent met in it', async () => {
		await show(OPPONENTS, 'singles');
		await expect
			.element(section().getByRole('link', { name: /^Kit Ashdown/ }))
			.toHaveAttribute('href', `/players/${KIT}/compare?format=singles`);
		await expect
			.element(section().getByRole('link', { name: /^Oren Quill/ }))
			.toHaveAttribute('href', `/players/${OREN}/compare`);
	});

	it('shows no rating and no Demonstration label', async () => {
		const screen = await show(OPPONENTS);
		expect(screen.container.textContent).not.toMatch(/Demonstration|Reliability|rating/i);
	});

	it('shows the first 5, and Show all opponents focuses the 6th by keyboard', async () => {
		await show(manyOpponents(7));
		await expect.element(rows().first()).toBeVisible();
		expect(rows().elements()).toHaveLength(5);
		const more = section().getByRole('button', { name: 'Show all opponents' });
		(more.element() as HTMLElement).focus();
		await userEvent.keyboard('{Enter}');
		await expect.poll(() => rows().elements().length).toBe(7);
		await expect.poll(() => rows().elements()[5]?.contains(document.activeElement)).toBe(true);
		expect(text(rows().elements()[5])).toContain('Opponent 6');
		await expect.element(more).not.toBeInTheDocument();
	});

	it('has no Show all with 5 opponents', async () => {
		await show(manyOpponents(5));
		await expect.element(rows().first()).toBeVisible();
		expect(rows().elements()).toHaveLength(5);
		expect(section().getByRole('button').elements()).toHaveLength(0);
	});

	it.each([
		['empty', EMPTY, 'An opponent shows here after 3 matches against them.'],
		[
			'sparse',
			SPARSE,
			'Play 2 more matches against the opponent you have met most, and they show here.'
		]
	])('says what unlocks the list when it is %s', async (_, answer, unlock) => {
		await show(answer);
		await expect.element(section().getByText('No opponent to show yet.')).toBeVisible();
		await expect.element(section().getByText(unlock)).toBeVisible();
		expect(section().getByRole('list').elements()).toHaveLength(0);
		expect(section().getByRole('link').elements()).toHaveLength(0);
	});

	it('says so while it loads', async () => {
		await show('loading');
		await expect
			.element(section().getByRole('status'))
			.toHaveTextContent('Loading your opponents…');
	});

	it.each([null, 'idle'])('is left out, with no word about why: %s', async (value) => {
		const screen =
			value === 'idle'
				? await render(FrequentOpponentsSection, {
						view: new FrequentOpponentsView(),
						format: 'doubles'
					})
				: await show(null);
		expect(screen.container.textContent?.trim()).toBe('');
	});

	it('shows a failure, and puts focus on the section once Try again settles', async () => {
		const fetch = await failedOnce(async () => OPPONENTS);
		await expect.element(section().getByText("Your opponents didn't load.")).toBeVisible();
		await tryAgainByKeyboard();
		await expect.element(rows().first()).toBeVisible();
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
			.element(section().getByText(/Your opponents need a connection\. Check it/))
			.toBeVisible();
	});

	it('fits a long name in a 320px column without scrolling sideways', async () => {
		await page.viewport(320, 800);
		await show({
			...OPPONENTS,
			opponents: [
				met(KIT, 'W'.repeat(120), {
					overall: winLoss(1234, 999, 2300),
					singles: winLoss(1000, 100, 1100),
					doubles: winLoss(234, 899, 1200)
				})
			]
		});
		await expect.element(rows().first()).toBeVisible();
		expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(
			document.documentElement.clientWidth
		);
	});
});
