/**
 * Find a player in Simple view (frontend#762): a short press, or a new address, ends what the
 * last search left. Review round 1, finding A: the old list stayed under the short-text error, a
 * late answer moved focus, the 429 retry showed old results, and the error outlived the address.
 * Made-up players only.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import type { SearchFn, SearchResult } from './search.js';
import SimpleFindPlayer from './simple-find-player.svelte';
import { KIT, openSearch } from './testing/simple-find.js';

const SHORT = 'Type at least 3 letters of a name, or the whole OPEN Code.';
const KIT_HIT: SearchResult = { ok: true, items: [{ code: KIT, name: 'Kit Arbel' }] };
const field = () => page.getByRole('searchbox', { name: 'Name or OPEN Code' });

afterEach(() => {
	vi.useRealTimers();
	vi.restoreAllMocks();
});

describe('a short press in a Simple search', () => {
	it('takes away the results of the last search', async () => {
		const { box, press } = await openSearch(KIT_HIT);
		await box.fill('kit');
		await press();
		await expect.element(page.getByRole('link', { name: /Kit Arbel/ })).toBeVisible();
		await box.fill('ki');
		await press();
		await expect.element(page.getByText(SHORT)).toBeVisible();
		expect(page.getByRole('link', { name: /Kit Arbel/ }).elements()).toHaveLength(0);
		expect(page.getByRole('heading', { level: 2 }).elements()).toHaveLength(0);
	});

	it('drops a search still under way, so its late answer moves nothing', async () => {
		let answer: (result: SearchResult) => void = () => {};
		const { box, press } = await openSearch(
			() => new Promise<SearchResult>((done) => (answer = done))
		);
		await box.fill('kit');
		await press();
		await expect.element(page.getByRole('status')).toHaveTextContent('Searching…');
		await box.fill('ki');
		await press();
		await expect.element(page.getByText(SHORT)).toBeVisible();
		answer(KIT_HIT);
		await new Promise((done) => setTimeout(done, 200));
		expect(page.getByRole('heading', { level: 2 }).elements()).toHaveLength(0);
		await expect.element(field()).toHaveFocus();
	});

	it('shows no old results when the wait after too many searches ends', async () => {
		vi.useFakeTimers();
		let calls = 0;
		const { box, press, search } = await openSearch(async () => {
			calls += 1;
			// Longer than any test may take, so the wait never ends on its own during a slow press.
			return calls === 1 ? { ok: false, kind: 'throttled', retryAfter: 3600 } : KIT_HIT;
		});
		await box.fill('kit');
		await press();
		await expect.element(page.getByText(/Too many searches/)).toBeVisible();
		await box.fill('ki');
		await press();
		await expect.element(page.getByText(SHORT)).toBeVisible();
		await vi.advanceTimersByTimeAsync(3_600_000);
		// The search again after the wait is itself a timer: let it run.
		await vi.advanceTimersByTimeAsync(1_000);
		await new Promise((done) => queueMicrotask(() => done(null)));
		expect(page.getByRole('link', { name: /Kit Arbel/ }).elements()).toHaveLength(0);
		expect(search).toHaveBeenCalledTimes(1);
		await expect.element(page.getByText(SHORT)).toBeVisible();
	});
});

describe('a new address after a short press', () => {
	it('takes the short-text error away', async () => {
		const search = vi.fn<SearchFn>().mockResolvedValue(KIT_HIT);
		const screen = await render(SimpleFindPlayer, {
			query: '',
			onsearch: () => {},
			search,
			lookup: async () => ({ ok: true, items: [] })
		});
		await field().fill('ki');
		await page.getByRole('button', { name: 'Search', exact: true }).click();
		await expect.element(page.getByText(SHORT)).toBeVisible();
		// Back or Forward to another search.
		await screen.rerender({ query: 'kit' });
		await expect.element(page.getByRole('link', { name: /Kit Arbel/ })).toBeVisible();
		expect(page.getByText(SHORT).elements()).toHaveLength(0);
		await expect.element(field()).not.toHaveAttribute('aria-invalid');
	});
});
