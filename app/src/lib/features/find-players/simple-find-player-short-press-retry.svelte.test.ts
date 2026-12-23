/**
 * Find a player in Simple view (frontend#762): a short press during the wait after too many
 * searches must not lose the search again once the wait ends. Delta review of 05df22ae: the short
 * press stopped the retry, so a later press within the wait settled on the wait message, and when
 * the wait ended nothing searched. Made-up players only.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { page } from 'vitest/browser';
import type { SearchResult } from './search.js';
import { KIT, openSearch } from './testing/simple-find.js';

const SHORT = 'Type at least 3 letters of a name, or the whole OPEN Code.';

afterEach(() => {
	vi.useRealTimers();
});

describe('a short press during the wait after too many searches', () => {
	it('still searches again for the text pressed later, once the wait ends', async () => {
		vi.useFakeTimers();
		let calls = 0;
		const { box, press, search } = await openSearch(async (): Promise<SearchResult> => {
			calls += 1;
			// Longer than any test may take, so the wait never ends on its own during a slow press.
			return calls === 1
				? { ok: false, kind: 'throttled', retryAfter: 3600 }
				: { ok: true, items: [{ code: KIT, name: 'Kit Vane' }] };
		});
		await box.fill('kit');
		await press();
		await expect.element(page.getByText(/Too many searches/)).toBeVisible();
		await box.fill('ki');
		await press();
		await expect.element(page.getByText(SHORT)).toBeVisible();
		await box.fill('kit v');
		await press();
		await expect.element(page.getByText(/Too many searches/)).toBeVisible();
		await vi.advanceTimersByTimeAsync(3_600_000);
		// The search again after the wait is itself a timer: let it run.
		await vi.advanceTimersByTimeAsync(1_000);
		expect(search).toHaveBeenCalledTimes(2);
		expect(search.mock.lastCall?.[0]).toBe('kit v');
		await expect.element(page.getByRole('link', { name: /Kit Vane/ })).toBeVisible();
	});
});
