import { afterEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page, userEvent } from 'vitest/browser';
import '../../../routes/layout.css'; // eslint-disable-line boundaries/dependencies -- a layout test needs the app styles
import HeadToHead from './head-to-head.svelte';
import {
	HEAD_TO_HEAD,
	NO_HEAD_TO_HEAD,
	PARTNERS,
	PROFILE_CODE,
	VIEWER_CODE,
	loadedHeadToHead,
	loadedPartners,
	manyPartners,
	winLoss
} from './partner-stats-testing.js';
import { HeadToHeadView, type HeadToHeadFetcher } from './partner-stats.svelte.js';
import { statsFailure } from './stats-testing.js';
import type { HeadToHead as HeadToHeadRecord } from './types.js';

// The Head-to-head section on another player's profile, read from the signed-in player's side.
// Made-up players and records.

const NAME = 'Oren Quill';
const text = (element: Element) => element.textContent?.replace(/\s+/g, ' ').trim();
const section = () => page.getByRole('region', { name: 'Head-to-head' });
const against = () => section().getByRole('group', { name: `You against ${NAME}` });
const together = () => section().getByRole('group', { name: `You with ${NAME} as partner` });

async function failingOnce(then: () => Promise<HeadToHeadRecord | null>) {
	const fetch = vi.fn<HeadToHeadFetcher>().mockRejectedValueOnce(statsFailure('server'));
	fetch.mockImplementation(then);
	const view = new HeadToHeadView({ viewer: async () => VIEWER_CODE, fetch });
	await view.load(PROFILE_CODE);
	return { view, fetch };
}

afterEach(() => {
	document.querySelectorAll('[data-test-title]').forEach((node) => node.remove());
});

describe('HeadToHead', () => {
	it('shows a Singles and a Doubles row against the player, as sent, and no Overall row', async () => {
		await render(HeadToHead, {
			view: await loadedHeadToHead(HEAD_TO_HEAD),
			partners: await loadedPartners(PARTNERS),
			name: NAME
		});
		await expect.element(against()).toBeVisible();
		expect(against().getByRole('listitem').elements().map(text)).toEqual([
			'Singles Wins 0 Losses 0 Played 0',
			'Doubles Wins 7 Losses 5 Played 12'
		]);
		expect(section().element().textContent).not.toMatch(
			/Overall|Mixed|Men's|Women's|Demonstration|Reliability|OPEN rating|official/i
		);
	});

	it('shows only the picked format, with no format heading of its own', async () => {
		await render(HeadToHead, {
			view: await loadedHeadToHead(HEAD_TO_HEAD),
			partners: await loadedPartners(PARTNERS),
			name: NAME,
			format: 'doubles'
		});
		await expect.element(against()).toBeVisible();
		expect(against().getByRole('listitem').elements().map(text)).toEqual([
			'Wins 7 Losses 5 Played 12'
		]);
		await expect.element(together()).toBeVisible();
	});

	it('shows the Singles record alone, and no partner group, with Singles picked', async () => {
		await render(HeadToHead, {
			view: await loadedHeadToHead(HEAD_TO_HEAD),
			partners: await loadedPartners(PARTNERS),
			name: NAME,
			format: 'singles'
		});
		await expect
			.element(against().getByText(`You haven't played against ${NAME} yet.`))
			.toBeVisible();
		await expect.element(together()).not.toBeInTheDocument();
	});

	it('says when the two have not played against each other yet', async () => {
		await render(HeadToHead, {
			view: await loadedHeadToHead(NO_HEAD_TO_HEAD),
			partners: await loadedPartners(PARTNERS),
			name: NAME
		});
		await expect
			.element(against().getByText(`You haven't played against ${NAME} yet.`))
			.toBeVisible();
		expect(against().getByRole('listitem').elements()).toHaveLength(0);
	});

	it("shows your record as partners, from the player's partner list", async () => {
		await render(HeadToHead, {
			view: await loadedHeadToHead(HEAD_TO_HEAD),
			partners: await loadedPartners(PARTNERS),
			name: NAME
		});
		await expect.element(together()).toBeVisible();
		const list = together().element().querySelector('dl');
		expect([...list!.querySelectorAll('dd')].map(text)).toEqual(['5', '3', '8']);
	});

	it('says when you have not partnered with the player yet', async () => {
		await render(HeadToHead, {
			view: await loadedHeadToHead(HEAD_TO_HEAD),
			partners: await loadedPartners(manyPartners(2)),
			name: NAME
		});
		await expect
			.element(together().getByText(`You haven't partnered with ${NAME} yet.`))
			.toBeVisible();
	});

	it('finds you past the first 5 partners', async () => {
		const many = manyPartners(6);
		many.partners.push({
			partner: { code: VIEWER_CODE, displayName: 'Tamsin Vale' },
			...winLoss(0, 1, 1)
		});
		await render(HeadToHead, {
			view: await loadedHeadToHead(HEAD_TO_HEAD),
			partners: await loadedPartners(many),
			name: NAME
		});
		const list = together().element().querySelector('dl');
		expect([...list!.querySelectorAll('dd')].map(text)).toEqual(['0', '1', '1']);
	});

	for (const [state, value] of [
		['hidden', null],
		['loading', 'loading'],
		['failed', statsFailure('server')]
	] as const) {
		it(`leaves the partner group out while the partners are ${state}`, async () => {
			await render(HeadToHead, {
				view: await loadedHeadToHead(HEAD_TO_HEAD),
				partners: await loadedPartners(value),
				name: NAME
			});
			await expect.element(against()).toBeVisible();
			await expect.element(together()).not.toBeInTheDocument();
			expect(section().element().textContent).not.toMatch(/partner/i);
		});
	}

	it('is left out, with no word about why, on a 404', async () => {
		const screen = await render(HeadToHead, {
			view: await loadedHeadToHead(null),
			partners: await loadedPartners(PARTNERS),
			name: NAME
		});
		expect(screen.container.querySelector('section')).toBeNull();
		expect(screen.container.textContent?.trim()).toBe('');
	});

	it('is left out on your own profile', async () => {
		const view = new HeadToHeadView({
			viewer: async () => VIEWER_CODE,
			fetch: async () => HEAD_TO_HEAD
		});
		await view.load(VIEWER_CODE);
		const screen = await render(HeadToHead, {
			view,
			partners: await loadedPartners(PARTNERS),
			name: 'Tamsin Vale'
		});
		expect(screen.container.querySelector('section')).toBeNull();
	});

	it('says so while it loads', async () => {
		await render(HeadToHead, {
			view: await loadedHeadToHead('loading'),
			partners: await loadedPartners(PARTNERS),
			name: NAME
		});
		await expect
			.element(section().getByRole('status'))
			.toHaveTextContent('Loading the head-to-head…');
	});

	it('shows a failure with Try again, which by keyboard loads it again', async () => {
		const { view, fetch } = await failingOnce(() => new Promise(() => {}));
		await render(HeadToHead, { view, partners: await loadedPartners(PARTNERS), name: NAME });
		await expect.element(section().getByText("The head-to-head didn't load.")).toBeVisible();
		const retry = section().getByRole('button', { name: 'Try again' });
		(retry.element() as HTMLElement).focus();
		await userEvent.keyboard('{Enter}');
		await expect
			.element(section().getByRole('status'))
			.toHaveTextContent('Loading the head-to-head…');
		expect(fetch).toHaveBeenCalledTimes(2);
	});

	it('puts focus on the section once Try again settles', async () => {
		const { view } = await failingOnce(async () => HEAD_TO_HEAD);
		await render(HeadToHead, { view, partners: await loadedPartners(PARTNERS), name: NAME });
		const retry = section().getByRole('button', { name: 'Try again' });
		(retry.element() as HTMLElement).focus();
		await userEvent.keyboard('{Enter}');
		await expect.element(against()).toBeVisible();
		await expect.poll(() => document.activeElement).toBe(section().element());
	});

	it('puts focus on the page title when Try again finds it hidden', async () => {
		const title = document.createElement('h1');
		title.tabIndex = -1;
		title.dataset.testTitle = '';
		title.textContent = NAME;
		document.body.prepend(title);
		const { view } = await failingOnce(async () => null);
		await render(HeadToHead, { view, partners: await loadedPartners(PARTNERS), name: NAME });
		const retry = section().getByRole('button', { name: 'Try again' });
		(retry.element() as HTMLElement).focus();
		await userEvent.keyboard('{Enter}');
		await expect.element(section()).not.toBeInTheDocument();
		await expect.poll(() => document.activeElement).toBe(title);
	});

	it('says when the player is offline', async () => {
		await render(HeadToHead, {
			view: await loadedHeadToHead(statsFailure('network')),
			partners: await loadedPartners(PARTNERS),
			name: NAME
		});
		await expect.element(page.getByText("You're offline.")).toBeVisible();
		await expect.element(page.getByText(/The head-to-head needs a connection/)).toBeVisible();
	});

	it('fits a long name in a 320px column without scrolling sideways', async () => {
		await page.viewport(320, 800);
		const long = 'W'.repeat(120);
		const screen = await render(HeadToHead, {
			view: await loadedHeadToHead(HEAD_TO_HEAD),
			partners: await loadedPartners(PARTNERS),
			name: long
		});
		await expect.element(section()).toBeVisible();
		expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(
			document.documentElement.clientWidth
		);
		expect((screen.container as HTMLElement).scrollWidth).toBeLessThanOrEqual(320);
	});
});
