/**
 * Find a player in Simple view (frontend#762): every failure shows at the field with the existing
 * message, and focus moves to the field. Made-up players and codes only.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { page } from 'vitest/browser';
import type { SearchResult } from './search.js';
import { KIT, openSearch } from './testing/simple-find.js';

// The field's description: the hint, then the error.
const description = (box: { element: () => Element }) =>
	(box.element().getAttribute('aria-describedby') ?? '')
		.split(' ')
		.map((id) => document.getElementById(id)?.textContent?.trim())
		.join(' ');

afterEach(() => {
	vi.useRealTimers();
	vi.restoreAllMocks();
});

const failed = (kind: Extract<SearchResult, { ok: false }>['kind']): SearchResult => ({
	ok: false,
	kind,
	retryAfter: null
});

async function expectAtField(message: string) {
	const box = page.getByRole('searchbox', { name: 'Name or OPEN Code' });
	await expect.element(page.getByText(message, { exact: true })).toBeVisible();
	await expect.element(box).toHaveAttribute('aria-invalid', 'true');
	expect(description(box)).toContain(message);
	await expect.element(box).toHaveFocus();
}

describe('Find a player in Simple view, when nothing is found', () => {
	it('says no players were found by that name', async () => {
		const { box, press } = await openSearch({ ok: true, items: [] });
		await box.fill('zzyzx');
		await press();
		await expectAtField('No players found. Check the spelling, or search by OPEN Code.');
	});

	it('says no player has the code, and what to try next', async () => {
		const { box, press, lookup, search } = await openSearch();
		await box.fill(KIT);
		await press();
		await expectAtField('No player has that OPEN Code. Check the code, or search by name.');
		expect(lookup).toHaveBeenCalledTimes(1);
		expect(lookup.mock.calls[0][0]).toBe(KIT);
		expect(search).not.toHaveBeenCalled();
	});

	it('asks for the whole code for part of one, and sends nothing', async () => {
		const { box, press, lookup, search } = await openSearch();
		await box.fill('P-KQ3M');
		await press();
		await expectAtField('Enter the whole OPEN Code, like P-XXXX-XXXX.');
		expect(lookup).not.toHaveBeenCalled();
		expect(search).not.toHaveBeenCalled();
	});
});

describe('Find a player in Simple view, when the search fails', () => {
	it.each([
		['signed-out', "You're signed out. Sign in again to search."],
		['offline', "We can't reach the server. Check your connection and try again."],
		['invalid', 'That search is not valid. Try a different name.'],
		['other', "We couldn't search just now. Try again."],
		['held', 'Accept the updated terms at the top of the page, then try again.']
	] as const)('shows the %s message at the field', async (kind, message) => {
		const { box, press } = await openSearch(failed(kind));
		await box.fill('kit');
		await press();
		await expectAtField(message);
	});

	it('shows the general message when the search throws', async () => {
		const { box, press } = await openSearch(() => Promise.reject(new Error('made up')));
		await box.fill('kit');
		await press();
		await expectAtField("We couldn't search just now. Try again.");
	});

	it('says how long to wait after too many searches, then shows the results by itself', async () => {
		vi.useFakeTimers();
		let calls = 0;
		const { box, press, search } = await openSearch(async () => {
			calls += 1;
			// Longer than any test may take, so the wait never ends on its own during a slow press.
			return calls === 1
				? { ok: false, kind: 'throttled', retryAfter: 3600 }
				: { ok: true, items: [{ code: KIT, name: 'Kit Arbel' }] };
		});
		await box.fill('kit');
		await press();
		await expectAtField('Too many searches. Try again in 1 hour.');
		expect(search).toHaveBeenCalledTimes(1);
		await vi.advanceTimersByTimeAsync(3_600_000);
		await expect.element(page.getByRole('link', { name: /Kit Arbel/ })).toBeVisible();
		expect(search).toHaveBeenCalledTimes(2);
		await expect.element(page.getByText(/Too many searches/)).not.toBeInTheDocument();
	});
});
