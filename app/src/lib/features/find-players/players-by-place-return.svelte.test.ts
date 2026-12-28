/**
 * Back and Forward show the search by place as the player left it, with no new search
 * (frontend#1000). SvelteKit's `snapshot` and `navigating` are stand-ins here: the test captures
 * and restores as a navigation would. Made-up players only.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import { snapshot } from '$app/navigation';
import { navigating } from '$app/state';
import { session } from '#lib/features/auth/index.js';
import { forgetKeptLists } from '#lib/features/players/index.js';
import PlayersByPlace from './players-by-place.svelte';
import type { PlaceSearchFn } from './search.js';
import { AUSTIN, cities, pageOf } from './testing/place.js';

vi.mock('$app/navigation', () => ({ goto: vi.fn(async () => {}), snapshot: vi.fn() }));
vi.mock('$app/state', () => {
	const navigating = $state<{ type: string | null }>({ type: null });
	return { navigating, page: { url: new URL('http://localhost/players?by=place') } };
});

type Options = {
	capture: () => string | null;
	restore: (value: string | null) => void;
	reset: () => void;
};
let entry: Options;
const going = navigating as unknown as { type: string | null };
const HOME = { region: 'Quenmarch', city: 'Zorvale' };
const search = vi.fn<PlaceSearchFn>(async ({ offset = 0 }) => pageOf(20, offset < 40, offset));

const city = () => page.getByRole('combobox', { name: 'City' });
const rows = () => page.getByRole('listitem');
const open = (readPlace = async () => HOME) =>
	render(PlayersByPlace, { search, readPlace, places: cities() });

/** Searches all of Texas for "made", loads a second page and leaves. Gives what the entry keeps. */
async function leave() {
	await open();
	await city().fill('Aus');
	await page.getByRole('option', { name: AUSTIN.label }).click();
	await page.getByRole('combobox', { name: 'Look in' }).selectOptions('All of Texas');
	await page.getByRole('searchbox', { name: 'Name (optional)' }).fill('made');
	await page.getByRole('button', { name: 'Search', exact: true }).click();
	await page.getByRole('button', { name: 'Show more' }).click();
	await expect.element(rows().nth(39)).toBeVisible();
	const key = entry.capture();
	await cleanup();
	search.mockClear();
	return key;
}

/** Goes back to the page: SvelteKit restores at the end of the navigation. */
async function back(key: string | null) {
	going.type = 'popstate';
	const screen = await open();
	entry.restore(key);
	going.type = null;
	return screen;
}

async function expectFresh() {
	await expect.element(city()).toHaveValue('Zorvale, Quenmarch');
	expect(rows().elements()).toHaveLength(0);
	expect(search).not.toHaveBeenCalled();
}

beforeEach(() => {
	vi.mocked(snapshot).mockImplementation((given) => {
		entry = given as unknown as Options;
	});
	search.mockClear();
	going.type = null;
	session.apply({ status: 'signed_in', email: 'quill@example.com' });
});
afterEach(async () => {
	await cleanup();
	forgetKeptLists();
	session.reset();
});

describe('PlayersByPlace on Back', () => {
	it('shows the form and every row again, and searches nothing', async () => {
		const key = await leave();
		await back(key);
		await expect.element(rows().nth(39)).toBeVisible();
		await expect.element(city()).toHaveValue(AUSTIN.label);
		await expect.element(page.getByRole('combobox', { name: 'Look in' })).toHaveValue('region');
		await expect
			.element(page.getByRole('searchbox', { name: 'Name (optional)' }))
			.toHaveValue('made');
		expect(search).not.toHaveBeenCalled();

		// Show more goes on from there.
		await page.getByRole('button', { name: 'Show more' }).click();
		await expect.element(rows().nth(59)).toBeVisible();
		expect(search.mock.calls.map(([query]) => query)).toEqual([
			{ region: 'Texas', city: '', q: 'made', offset: 40 }
		]);
	});

	it('shows a form that was not searched yet as it was left', async () => {
		await open();
		await city().fill('Aus');
		await page.getByRole('option', { name: AUSTIN.label }).click();
		const key = entry.capture();
		await cleanup();
		await back(key);
		await expect.element(city()).toHaveValue(AUSTIN.label);
		expect(rows().elements()).toHaveLength(0);
	});

	it.each<[string, () => Promise<typeof HOME>]>([
		['had not answered', () => new Promise(() => {})],
		['had failed', () => Promise.reject(new Error('made-up failure'))]
	])('reads the own place again when that read %s', async (_, readPlace) => {
		await open(readPlace);
		await expect.element(city()).toHaveValue('');
		await page.getByRole('searchbox', { name: 'Name (optional)' }).fill('made');
		const key = entry.capture();
		await cleanup();
		await back(key);
		await expect.element(city()).toHaveValue('Zorvale, Quenmarch');
		await expect
			.element(page.getByRole('searchbox', { name: 'Name (optional)' }))
			.toHaveValue('made');
	});

	it('keeps the City field empty when the player emptied it', async () => {
		await open();
		await expect.element(city()).toHaveValue('Zorvale, Quenmarch');
		await city().fill('');
		const key = entry.capture();
		await cleanup();
		await back(key);
		await new Promise((done) => setTimeout(done, 50));
		await expect.element(city()).toHaveValue('');
	});

	it('keeps only a key in the history entry, never a place or a name', async () => {
		expect(await leave()).toMatch(/^\d+-\d+$/);
	});

	it("opens on the player's own place with no results after a reload", async () => {
		const key = await leave();
		forgetKeptLists();
		await back(key);
		await expectFresh();
	});

	it('shows another account nothing that was kept', async () => {
		const key = await leave();
		session.apply({ status: 'signed_in', email: 'wren@example.com' });
		await back(key);
		await expectFresh();
	});

	it('keeps nothing once the player is signed out', async () => {
		await open();
		await expect.element(city()).toHaveValue('Zorvale, Quenmarch');
		session.apply({ status: 'signed_out' });
		expect(entry.capture()).toBeNull();
	});

	it('drops a read of the own place that lands after the page came back', async () => {
		const key = await leave();
		let arrive: (own: typeof HOME) => void = () => {};
		await open(() => new Promise((resolve) => (arrive = resolve)));
		entry.restore(key);
		await expect.element(rows().nth(39)).toBeVisible();
		arrive(HOME);
		await new Promise((done) => setTimeout(done, 50));
		await expect.element(city()).toHaveValue(AUSTIN.label);
	});

	it('shows the entry it went to when the page stays, and the own place when nothing is kept', async () => {
		const key = await leave();
		await open();
		await expect.element(city()).toHaveValue('Zorvale, Quenmarch');
		entry.restore(key);
		await expect.element(rows().nth(39)).toBeVisible();
		entry.restore(null);
		await expectFresh();
	});
});
