import { afterEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page, userEvent } from 'vitest/browser';
import '../../../routes/layout.css'; // eslint-disable-line boundaries/dependencies -- a layout test needs the app styles
import PartnerRecords from './partner-records.svelte';
import {
	PARTNERS,
	PROFILE_CODE,
	averaging,
	loadedPartners,
	manyPartners,
	needing,
	partner,
	partnersWith,
	winLoss
} from './partner-stats-testing.js';
import { PARTNER_RESULTS_NOTE } from './partner-results.js';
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
			/total|Pilot rating|Reliability|OPEN rating|official/i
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

// Your results with each partner against what the ratings predicted (frontend#800).
describe('PartnerRecords with your results', () => {
	const label = () => section().getByRole('button', { name: /^Pilot rating/ });
	/** The names in a list, in order. */
	const names = (list: string) =>
		section()
			.getByRole('list', { name: list, exact: true })
			.getByRole('listitem')
			.elements()
			.map((row) => /Partner \d+/.exec(row.textContent ?? '')?.[0]);
	const show = async (stats: ReturnType<typeof partnersWith>, yours = true) =>
		render(PartnerRecords, { view: await loadedPartners(stats), name: NAME, yours });

	it('puts your best results first, then the rest in the order sent, with one label', async () => {
		await show(
			partnersWith(averaging(-0.031), averaging(0.012, 5), needing(3), averaging(0.032), null)
		);
		await expect.element(section()).toBeVisible();
		expect(section().getByRole('heading', { level: 2 }).elements().map(text)).toEqual([
			'Best results together',
			'Your other partners'
		]);
		expect(rows().elements().map(text)).toEqual([
			'P4 Partner 4 3.2 more points in every 100 than predicted, over 12 matches Played 2 Won 2 Lost 0',
			'P2 Partner 2 1.2 more points in every 100 than predicted, over 5 matches Played 4 Won 4 Lost 0',
			'P1 Partner 1 3.1 fewer points in every 100 than predicted, over 12 matches Played 5 Won 5 Lost 0',
			'P3 Partner 3 3 more matches to compare your results Played 3 Won 3 Lost 0',
			'P5 Partner 5 Played 1 Won 1 Lost 0'
		]);
		expect(names('Best results together')).toEqual(['Partner 4', 'Partner 2']);
		expect(names('Your other partners')).toEqual(['Partner 1', 'Partner 3', 'Partner 5']);
		expect(label().elements()).toHaveLength(1);
		await expect.element(section().getByText(PARTNER_RESULTS_NOTE)).toBeVisible();
	});

	it('gives a value below zero the tone of any other', async () => {
		await show(partnersWith(averaging(-0.031), averaging(0.032), needing(2)));
		const colors = [/fewer points/, /more points/, /more matches/].map(
			(words) => getComputedStyle(section().getByText(words).element()).color
		);
		expect(new Set(colors).size).toBe(1);
	});

	it('is one list with no group labels and no pilot rating under the minimum', async () => {
		await show(partnersWith(needing(4), needing(1)));
		await expect.element(section().getByText('1 more match to compare your results')).toBeVisible();
		expect(names(`Partners of ${NAME}`)).toEqual(['Partner 1', 'Partner 2']);
		expect(page.getByRole('heading').elements()).toHaveLength(0);
		await expect.element(section().getByText(PARTNER_RESULTS_NOTE)).toBeVisible();
		expect(section().getByRole('button').elements()).toHaveLength(0);
	});

	it('shows only the first group when nobody else is left', async () => {
		await show(partnersWith(averaging(0.01), averaging(0.02)));
		await expect.element(section()).toBeVisible();
		expect(section().getByRole('heading').elements().map(text)).toEqual(['Best results together']);
		expect(rows().elements()).toHaveLength(2);
	});

	it('shows 5 other partners, and Show all focuses the first row it added', async () => {
		await show(
			partnersWith(
				averaging(0.02),
				needing(1),
				needing(1),
				needing(1),
				needing(1),
				needing(1),
				needing(1)
			)
		);
		await expect.element(rows().first()).toBeVisible();
		expect(rows().elements()).toHaveLength(6);
		(section().getByRole('button', { name: 'Show all partners' }).element() as HTMLElement).focus();
		await userEvent.keyboard('{Enter}');
		await expect.poll(() => text(document.activeElement!)).toContain('Partner 7');
		expect(rows().elements()).toHaveLength(7);
	});

	it.each([
		['without the field', manyPartners(3), true],
		['on a page that is not yours', partnersWith(averaging(0.03), needing(2)), false]
	])('shows only the records %s', async (_, stats, yours) => {
		const screen = await show(stats, yours);
		await expect.element(rows().first()).toBeVisible();
		expect(names(`Partners of ${NAME}`)).toEqual(
			stats.partners.map((item) => item.partner.displayName)
		);
		expect(section().getByRole('button').elements()).toHaveLength(0);
		expect(screen.container.textContent).not.toMatch(/predicted|compare|together|other partners/i);
	});
});
