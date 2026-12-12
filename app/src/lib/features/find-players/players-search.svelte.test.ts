import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { parsePlayerCode, type PlayerCode } from '#lib/domain/index.js';
import { PLAYERS } from '#lib/mocks/fixtures.js';
import type { SearchFn, SearchOptions, SearchResult } from './search.js';
import PlayersSearch from './players-search.svelte';

function code(key: string): PlayerCode {
	const parsed = parsePlayerCode(PLAYERS.find((p) => p.key === key)!.code);
	if (!parsed.ok) throw new Error('bad fixture code');
	return parsed.value;
}

const BEA = code('bea');
const ROSA = code('rosa');

const two: SearchResult = {
	ok: true,
	items: [
		{ code: BEA, name: 'Bea Marlowe' },
		{ code: ROSA, name: 'Rosa Fenwick' }
	]
};

type LookupFn = (c: PlayerCode, options?: SearchOptions) => Promise<SearchResult>;

async function setup(
	answer: SearchResult | Promise<SearchResult> = two,
	found: SearchResult = { ok: true, items: [{ code: BEA, name: 'Bea Marlowe' }] },
	query = ''
) {
	const search = vi.fn<SearchFn>().mockImplementation(async () => answer);
	const lookup = vi.fn<LookupFn>().mockImplementation(async () => found);
	const screen = await render(PlayersSearch, { search, lookup, query });
	const box = screen.getByRole('searchbox', { name: 'Name or OPEN code' });
	return { screen, search, lookup, box };
}

describe('PlayersSearch', () => {
	it('shows the place, every rating the backend sent and one Demonstration notice', async () => {
		const { screen, box } = await setup({
			ok: true,
			items: [
				{
					code: BEA,
					name: 'Bea Marlowe',
					city: 'Plinthaven',
					region: 'Ostrevain',
					ratings: [
						{ format: 'singles', value: 3.05, reliabilityLevel: 'reliable', demonstration: true },
						{ format: 'doubles', value: 3.4, reliabilityLevel: 'building', demonstration: true },
						{
							format: 'mixed_doubles',
							value: 3.42,
							reliabilityLevel: 'new',
							demonstration: true
						}
					]
				},
				{ code: ROSA, name: 'Rosa Fenwick' }
			]
		});
		await box.fill('mar');
		await expect.element(screen.getByText('Plinthaven, Ostrevain')).toBeVisible();
		await expect.element(screen.getByText('Singles')).toBeVisible();
		await expect.element(screen.getByText('3.05')).toBeVisible();
		await expect.element(screen.getByText('Mixed doubles')).toBeVisible();
		for (const name of ['Reliability: Reliable', 'Reliability: Building', 'Reliability: New']) {
			await expect.element(screen.getByRole('img', { name })).toBeVisible();
		}
		// One label above the results, not one per player.
		expect(
			screen.getByRole('button', { name: 'Demonstration, what this means' }).elements()
		).toHaveLength(1);
		await expect
			.element(screen.getByRole('button', { name: 'Demonstration, what this means' }))
			.toBeVisible();
		// A player with nothing to show has just the name.
		const rosa = screen.getByRole('link', { name: 'Rosa Fenwick' });
		await expect.element(rosa).not.toHaveTextContent('Reliability');
	});

	it('shows no Demonstration notice when no result has a rating', async () => {
		const { screen, box } = await setup();
		await box.fill('mar');
		await expect.element(screen.getByRole('link', { name: 'Bea Marlowe' })).toBeVisible();
		expect(
			screen.getByRole('button', { name: 'Demonstration, what this means' }).elements()
		).toHaveLength(0);
	});

	it('starts with the title, a short intro and an empty search field', async () => {
		const { screen, box, search } = await setup();
		await expect.element(screen.getByRole('heading', { level: 1, name: 'Players' })).toBeVisible();
		await expect.element(screen.getByText('Find a player by name or OPEN code.')).toBeVisible();
		await expect.element(box).toHaveValue('');
		expect(screen.container.querySelector('ul')).toBeNull();
		expect(search).not.toHaveBeenCalled();
	});

	it('lists the players found as links to their profiles, and announces how many', async () => {
		const { screen, box, search } = await setup();
		await box.fill('mar');
		const bea = screen.getByRole('link', { name: 'Bea Marlowe' });
		await expect.element(bea).toHaveAttribute('href', `/players/${BEA}`);
		await expect
			.element(screen.getByRole('link', { name: 'Rosa Fenwick' }))
			.toHaveAttribute('href', `/players/${ROSA}`);
		expect(search).toHaveBeenCalledTimes(1);
		expect(search.mock.calls[0][0]).toBe('mar');
		await expect.element(screen.getByRole('status')).toHaveTextContent('2 players found');
		// The initials stand in for a picture, and show only the name to a screen reader.
		const avatar = bea.element().querySelector('[data-slot="avatar"]') as HTMLElement;
		expect(avatar.textContent?.trim()).toBe('BM');
		expect(avatar.getAttribute('aria-hidden')).toBe('true');
		// Rows show the name only, not the code, for now.
		expect(bea.element().textContent).not.toContain(BEA);
	});

	it('says "1 player found" for one player', async () => {
		const { screen, box } = await setup({
			ok: true,
			items: [{ code: ROSA, name: 'Rosa Fenwick' }]
		});
		await box.fill('ros');
		await expect.element(screen.getByRole('status')).toHaveTextContent('1 player found');
	});

	it('searches on any input event, as a paste or autofill sends', async () => {
		const { screen, box, search } = await setup();
		const input = box.element() as HTMLInputElement;
		input.value = 'Bea';
		input.dispatchEvent(new Event('input', { bubbles: true }));
		await expect.element(screen.getByRole('link', { name: 'Bea Marlowe' })).toBeVisible();
		expect(search.mock.calls[0][0]).toBe('Bea');
	});

	it('says when nobody was found', async () => {
		const { screen, box } = await setup({ ok: true, items: [] });
		await box.fill('zzz');
		const message = 'No players found. Check the spelling, or search by OPEN code.';
		await expect.element(screen.getByText(message, { exact: true })).toBeVisible();
		await expect.element(screen.getByRole('status')).toHaveTextContent(message);
	});

	it('shows that it is searching while the answer loads', async () => {
		const { screen, box } = await setup(new Promise<SearchResult>(() => {}));
		await box.fill('bea');
		await expect.element(screen.getByText('Searching…')).toBeVisible();
	});

	it('says how long to wait after too many searches', async () => {
		const { screen, box } = await setup({ ok: false, kind: 'throttled', retryAfter: 20 });
		await box.fill('bea');
		const message = 'Too many searches. Try again in 20 seconds.';
		await expect.element(screen.getByText(message)).toBeVisible();
		await expect.element(screen.getByRole('status')).toHaveTextContent(message);
	});

	it('says when the server can not be reached', async () => {
		const { screen, box } = await setup({ ok: false, kind: 'offline', retryAfter: null });
		await box.fill('bea');
		await expect
			.element(screen.getByText("We can't reach the server. Check your connection and try again."))
			.toBeVisible();
	});

	it('says when the player is signed out', async () => {
		const { screen, box } = await setup({ ok: false, kind: 'signed-out', retryAfter: null });
		await box.fill('bea');
		await expect
			.element(screen.getByText("You're signed out. Sign in again to search."))
			.toBeVisible();
	});

	it('asks for the whole code for part of one, and sends nothing', async () => {
		const { screen, box, search, lookup } = await setup();
		await box.fill('P-7K3M');
		const hint = 'Enter the whole OPEN code, like P-XXXX-XXXX.';
		await expect.element(screen.getByText(hint)).toBeVisible();
		await expect.element(screen.getByRole('status')).toHaveTextContent(hint);
		await new Promise((r) => setTimeout(r, 400));
		expect(search).not.toHaveBeenCalled();
		expect(lookup).not.toHaveBeenCalled();
	});

	it('looks up a whole code and shows that player', async () => {
		const { screen, box, search, lookup } = await setup();
		await box.fill(BEA.toLowerCase());
		await expect
			.element(screen.getByRole('link', { name: 'Bea Marlowe' }))
			.toHaveAttribute('href', `/players/${BEA}`);
		expect(lookup).toHaveBeenCalledTimes(1);
		expect(lookup.mock.calls[0][0]).toBe(BEA);
		expect(search).not.toHaveBeenCalled();
		await expect.element(screen.getByRole('status')).toHaveTextContent('1 player found');
	});

	it('says so when no player has the code', async () => {
		const { screen, box } = await setup(two, { ok: true, items: [] });
		await box.fill(BEA);
		await expect.element(screen.getByText('No player has that OPEN code.')).toBeVisible();
	});

	it('searches again for text it starts with, as Back to the page gives it', async () => {
		const { screen, box, search } = await setup(two, undefined, 'mar');
		await expect.element(box).toHaveValue('mar');
		await expect.element(screen.getByRole('link', { name: 'Bea Marlowe' })).toBeVisible();
		expect(search.mock.calls[0][0]).toBe('mar');
	});
});
