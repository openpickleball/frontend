/**
 * Back and Forward show the rows the player left, with no new read (frontend#861). SvelteKit's
 * `snapshot` and `navigating` are stand-ins here: the test captures and restores as a navigation
 * would. Made-up players only.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import { snapshot } from '$app/navigation';
import { navigating } from '$app/state';
import { session } from '#lib/features/auth/index.js';
import { forgetKeptLists as forgetRankings } from '#lib/features/players/index.js';
import { RankingFeed, type RankingFetcher } from './ranking-feed.svelte.js';
import RankingsPage from './rankings-page.svelte';
import type { RankingFormat } from './rankings.js';
import { rankingEntry, rankingPage } from './testing.js';

vi.mock('$app/navigation', () => ({ goto: vi.fn(async () => {}), snapshot: vi.fn() }));
vi.mock('$app/state', () => {
	const navigating = $state<{ type: string | null }>({ type: null });
	return { navigating, page: { url: new URL('http://localhost/players') } };
});

type Options = {
	capture: () => string | null;
	restore: (value: string | null) => void;
	reset: () => void;
};
let entry: Options;
const going = navigating as unknown as { type: string | null };

const fetch = vi.fn<RankingFetcher>(async (_format, _area, offset) =>
	rankingPage(
		Array.from({ length: 5 }, (_, index) => rankingEntry(offset + index + 1)),
		{ hasMore: offset < 10 }
	)
);
const rows = () => page.getByRole('list', { name: /rankings/ }).getByRole('listitem');

async function open(format: RankingFormat = 'doubles') {
	return render(RankingsPage, {
		feed: new RankingFeed(fetch),
		format,
		readPlace: async () => ({ region: '', city: '' })
	});
}

/** Opens the page, loads a second page of rows and leaves. Returns what the entry keeps. */
async function leaveWithTen() {
	await open();
	await page.getByRole('button', { name: 'Show more' }).click();
	await expect.element(rows().nth(9)).toBeVisible();
	const key = entry.capture();
	await cleanup();
	fetch.mockClear();
	return key;
}

/** Goes back to the page: SvelteKit restores at the end of the navigation. */
async function back(key: string | null, format?: RankingFormat) {
	going.type = 'popstate';
	const screen = await open(format);
	await new Promise((done) => setTimeout(done, 50));
	// Nothing is read before the entry says what it kept.
	expect(fetch).not.toHaveBeenCalled();
	entry.restore(key);
	going.type = null;
	return screen;
}

beforeEach(() => {
	vi.mocked(snapshot).mockImplementation((given) => {
		entry = given as unknown as Options;
	});
	fetch.mockClear();
	going.type = null;
	session.apply({ status: 'signed_in', email: 'quill@example.com' });
});
afterEach(async () => {
	await cleanup();
	forgetRankings();
	session.reset();
});

describe('RankingsPage on Back', () => {
	it('shows the rows it was left with, and reads nothing', async () => {
		const key = await leaveWithTen();
		await back(key);
		await expect.element(rows().nth(9)).toBeVisible();
		expect(fetch).not.toHaveBeenCalled();

		// Show more goes on from there.
		await page.getByRole('button', { name: 'Show more' }).click();
		await expect.element(rows().nth(14)).toBeVisible();
		expect(fetch).toHaveBeenCalledOnce();
		expect(fetch.mock.calls[0][2]).toBe(10);
	});

	it('keeps only a key in the history entry, never a name', async () => {
		expect(await leaveWithTen()).toMatch(/^\d+-\d+$/);
	});

	it('reads the first page when nothing is kept under the key, as after a reload', async () => {
		const key = await leaveWithTen();
		forgetRankings();
		await back(key);
		await expect.element(rows().nth(4)).toBeVisible();
		expect(rows().elements()).toHaveLength(5);
		expect(fetch).toHaveBeenCalledOnce();
	});

	it('reads the pick in the address when the kept rows are for another', async () => {
		const key = await leaveWithTen();
		await back(key, 'singles');
		await expect.element(rows().nth(4)).toBeVisible();
		expect(rows().elements()).toHaveLength(5);
		expect(fetch.mock.calls[0][0]).toBe('singles');
	});

	it('shows another account nothing that was kept', async () => {
		const key = await leaveWithTen();
		session.apply({ status: 'signed_in', email: 'wren@example.com' });
		await back(key);
		await expect.element(rows().nth(4)).toBeVisible();
		expect(rows().elements()).toHaveLength(5);
		expect(fetch).toHaveBeenCalledOnce();
	});

	it('keeps nothing once the player is signed out', async () => {
		await open();
		await expect.element(rows().nth(4)).toBeVisible();
		session.apply({ status: 'signed_out' });
		expect(entry.capture()).toBeNull();
	});

	it('uses a new key for a new entry while the page stays', async () => {
		await open();
		await expect.element(rows().nth(4)).toBeVisible();
		const first = entry.capture();
		entry.reset();
		expect(entry.capture()).not.toBe(first);
	});
});
