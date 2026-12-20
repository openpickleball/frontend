import { afterEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page, userEvent } from 'vitest/browser';
import '../../../routes/layout.css'; // eslint-disable-line boundaries/dependencies -- a layout test needs the app styles
import PartnerRecords from './partner-records.svelte';
import {
	PARTNERS,
	PROFILE_CODE,
	loadedPartners,
	manyPartners,
	partner,
	winLoss
} from './partner-stats-testing.js';
import { PartnerStatsView, type PartnerStatsFetcher } from './partner-stats.svelte.js';
import { statsFailure } from './stats-testing.js';

// The Partners section on a profile, with made-up players and records.

const text = (element: Element) => element.textContent?.replace(/\s+/g, ' ').trim();
const section = () => page.getByRole('region', { name: 'Partners' });
const rows = () => section().getByRole('listitem');
const NAME = 'Oren Quill';

/** A loader that fails once, then answers with `then`. */
async function failingOnce(then: () => ReturnType<PartnerStatsFetcher>) {
	const fetch = vi.fn<PartnerStatsFetcher>().mockRejectedValueOnce(statsFailure('server'));
	fetch.mockImplementation(then);
	const view = new PartnerStatsView(fetch);
	await view.load(PROFILE_CODE);
	return { view, fetch };
}

afterEach(() => {
	document.querySelectorAll('[data-test-title]').forEach((node) => node.remove());
});

describe('PartnerRecords', () => {
	it('shows a row per partner, in the order sent, with Played, Won and Lost as sent', async () => {
		await render(PartnerRecords, { view: await loadedPartners(PARTNERS), name: NAME });
		await expect.element(section()).toBeVisible();
		expect(rows().elements().map(text)).toEqual([
			'KA Kit Ashdown Played 38 Won 24 Lost 14',
			'TV Tamsin Vale Played 8 Won 5 Lost 3',
			'IP Inactive player Played 2 Won 1 Lost 1'
		]);
	});

	it('links each partner to their profile, and the inactive item to nothing', async () => {
		await render(PartnerRecords, { view: await loadedPartners(PARTNERS), name: NAME });
		const kit = section().getByRole('link', { name: /^Kit Ashdown/ });
		await expect
			.element(kit)
			.toHaveAttribute('href', `/players/${PARTNERS.partners[0].partner.code}`);
		await expect.element(section().getByRole('link', { name: /^Tamsin Vale/ })).toBeVisible();
		expect(section().getByRole('link').elements()).toHaveLength(2);
		await expect.element(section().getByText('Inactive player')).toBeVisible();
	});

	it('has no visible section title, since the page label already names the page', async () => {
		await render(PartnerRecords, { view: await loadedPartners(PARTNERS), name: NAME });
		await expect.element(section()).toBeVisible();
		expect(page.getByRole('heading').elements()).toHaveLength(0);
	});

	it('adds nothing up and says nothing about a rating', async () => {
		const screen = await render(PartnerRecords, {
			view: await loadedPartners(PARTNERS),
			name: NAME
		});
		expect(screen.container.textContent).not.toMatch(
			/total|Demonstration|Reliability|OPEN rating|official/i
		);
	});

	it('shows the intro line above the list when one is given', async () => {
		// `intro` is also a Svelte render option, so it goes under `props`.
		await render(PartnerRecords, {
			props: {
				view: await loadedPartners(PARTNERS),
				name: NAME,
				intro: 'Your record with each partner you have played doubles with.'
			}
		});
		await expect
			.element(section().getByText('Your record with each partner you have played doubles with.'))
			.toBeVisible();
	});

	it('shows the first 5, and Show all partners shows the rest by keyboard, focusing the 6th', async () => {
		await render(PartnerRecords, { view: await loadedPartners(manyPartners(7)), name: NAME });
		await expect.element(rows().first()).toBeVisible();
		expect(rows().elements()).toHaveLength(5);
		const more = section().getByRole('button', { name: 'Show all partners' });
		(more.element() as HTMLElement).focus();
		await userEvent.keyboard('{Enter}');
		await expect.poll(() => rows().elements().length).toBe(7);
		await expect.poll(() => rows().elements()[5]?.contains(document.activeElement)).toBe(true);
		expect(rows().elements()[5].contains(document.activeElement)).toBe(true);
		expect(text(rows().elements()[5])).toContain('Partner 6');
		await expect.element(more).not.toBeInTheDocument();
	});

	it('has no Show all with 5 partners or fewer', async () => {
		await render(PartnerRecords, { view: await loadedPartners(manyPartners(5)), name: NAME });
		await expect.element(rows().first()).toBeVisible();
		expect(rows().elements()).toHaveLength(5);
		await expect.element(page.getByRole('button')).not.toBeInTheDocument();
	});

	it('reaches every partner link by Tab', async () => {
		await render(PartnerRecords, { view: await loadedPartners(PARTNERS), name: NAME });
		await expect.element(rows().first()).toBeVisible();
		await userEvent.tab();
		expect(document.activeElement?.textContent).toContain('Kit Ashdown');
		await userEvent.tab();
		expect(document.activeElement?.textContent).toContain('Tamsin Vale');
	});

	it('says when no doubles match has counted yet', async () => {
		await render(PartnerRecords, { view: await loadedPartners({ partners: [] }), name: NAME });
		await expect.element(section().getByText('No counted doubles matches yet.')).toBeVisible();
	});

	it('is left out, with no word about why, on a 404', async () => {
		const screen = await render(PartnerRecords, { view: await loadedPartners(null), name: NAME });
		expect(screen.container.querySelector('section')).toBeNull();
		expect(screen.container.textContent?.trim()).toBe('');
	});

	it('says so while it loads', async () => {
		await render(PartnerRecords, { view: await loadedPartners('loading'), name: NAME });
		await expect.element(section().getByRole('status')).toHaveTextContent('Loading partners…');
	});

	it('shows a failure with Try again, which by keyboard loads the partners again', async () => {
		const { view, fetch } = await failingOnce(() => new Promise(() => {}));
		await render(PartnerRecords, { view, name: NAME });
		await expect.element(section().getByText("Partners didn't load.")).toBeVisible();
		await expect.element(section().getByText(/Something went wrong on our side/)).toBeVisible();
		const retry = section().getByRole('button', { name: 'Try again' });
		(retry.element() as HTMLElement).focus();
		await userEvent.keyboard('{Enter}');
		await expect.element(section().getByRole('status')).toHaveTextContent('Loading partners…');
		expect(fetch).toHaveBeenCalledTimes(2);
	});

	it('puts focus on the section once Try again settles', async () => {
		const { view } = await failingOnce(async () => PARTNERS);
		await render(PartnerRecords, { view, name: NAME });
		const retry = section().getByRole('button', { name: 'Try again' });
		(retry.element() as HTMLElement).focus();
		await userEvent.keyboard('{Enter}');
		await expect.element(rows().first()).toBeVisible();
		await expect.poll(() => document.activeElement).toBe(section().element());
	});

	it('puts focus on the page title when Try again finds the partners hidden', async () => {
		const title = document.createElement('h1');
		title.tabIndex = -1;
		title.dataset.testTitle = '';
		title.textContent = NAME;
		document.body.prepend(title);
		const { view } = await failingOnce(async () => null);
		await render(PartnerRecords, { view, name: NAME });
		const retry = section().getByRole('button', { name: 'Try again' });
		(retry.element() as HTMLElement).focus();
		await userEvent.keyboard('{Enter}');
		await expect.element(section()).not.toBeInTheDocument();
		await expect.poll(() => document.activeElement).toBe(title);
	});

	it('says when the player is offline, and after too many requests', async () => {
		const offline = await render(PartnerRecords, {
			view: await loadedPartners(statsFailure('network')),
			name: NAME
		});
		await expect.element(page.getByText("You're offline.")).toBeVisible();
		await expect.element(page.getByText(/Partners need a connection/)).toBeVisible();
		offline.unmount();
		await render(PartnerRecords, {
			view: await loadedPartners(statsFailure('throttled')),
			name: NAME
		});
		await expect.element(page.getByText(/Too many requests in a short time/)).toBeVisible();
	});

	it('fits a long name in a 320px column without scrolling sideways', async () => {
		await page.viewport(320, 800);
		const long = { partners: [partner(PROFILE_CODE, 'W'.repeat(120), winLoss(1234, 999, 2300))] };
		const screen = await render(PartnerRecords, { view: await loadedPartners(long), name: NAME });
		await expect.element(rows().first()).toBeVisible();
		expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(
			document.documentElement.clientWidth
		);
		expect((screen.container as HTMLElement).scrollWidth).toBeLessThanOrEqual(320);
	});
});
