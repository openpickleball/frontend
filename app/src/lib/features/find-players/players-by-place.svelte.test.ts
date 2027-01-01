// The search by place on Players (frontend#1000): when it asks, what it sends, and its words.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render } from 'vitest-browser-svelte';
import { page, userEvent } from 'vitest/browser';
import '../../../routes/layout.css'; // eslint-disable-line boundaries/dependencies -- without the app styles, the list of cities covers Search
import { session } from '#lib/features/auth/index.js';
import PlayersByPlace from './players-by-place.svelte';
import type { PlaceResult, PlaceSearchFn, SearchFailure } from './search.js';
import { AUSTIN, BERLIN, cities, pageOf } from './testing/place.js';

vi.mock('$app/navigation', () => ({ goto: vi.fn(async () => {}), snapshot: vi.fn() }));

const NOWHERE = { region: '', city: '' };
const HOME = { region: 'Quenmarch', city: 'Zorvale' };
const search = vi.fn<PlaceSearchFn>();

const city = () => page.getByRole('combobox', { name: 'City' });
const lookIn = () => page.getByRole('combobox', { name: 'Look in' });
const name = () => page.getByRole('searchbox', { name: 'Name (optional)' });
const press = () => page.getByRole('button', { name: 'Search', exact: true }).click();
const said = (text: string) =>
	expect.element(page.getByRole('status').filter({ hasText: text })).toBeVisible();

async function open(own: Promise<typeof NOWHERE> = Promise.resolve(NOWHERE), text = '') {
	return render(PlayersByPlace, {
		name: text,
		search,
		readPlace: () => own,
		places: cities()
	});
}

async function pick(label = AUSTIN.label) {
	await city().fill(label.slice(0, 3));
	await page.getByRole('option', { name: label }).click();
	await expect.element(city()).toHaveValue(label);
}

beforeEach(() => {
	search.mockReset();
	search.mockResolvedValue(pageOf(3));
	session.apply({ status: 'signed_in', email: 'quill@example.com' });
});
afterEach(async () => {
	await cleanup();
	session.reset();
});

describe('what a search by place sends', () => {
	it('searches a picked city, and nothing before Search is pressed', async () => {
		await open();
		await pick();
		await lookIn().selectOptions('All of Texas');
		await lookIn().selectOptions('Austin');
		await name().fill('kit');
		await name().fill('');
		await new Promise((done) => setTimeout(done, 400));
		expect(search).not.toHaveBeenCalled();
		await press();
		await said('3 players found');
		expect(search).toHaveBeenCalledOnce();
		expect(search.mock.calls[0][0]).toEqual({ region: 'Texas', city: 'Austin', q: '' });
	});

	it('searches the whole region, with a name, from Enter in the name box', async () => {
		await open();
		await pick();
		await expect.element(lookIn()).toHaveValue('city');
		await lookIn().selectOptions('All of Texas');
		await name().fill(' kit ');
		await userEvent.keyboard('{Enter}');
		await expect
			.element(page.getByRole('heading', { level: 2, name: 'Players in Texas · kit' }))
			.toBeVisible();
		expect(search.mock.calls[0][0]).toEqual({ region: 'Texas', city: '', q: 'kit' });
	});

	it('goes back to the city when another one is picked', async () => {
		await open(Promise.resolve(HOME));
		await lookIn().selectOptions('All of Quenmarch');
		await pick();
		await expect.element(lookIn()).toHaveValue('city');
	});
});

describe("the player's own place", () => {
	it('starts in the City field, as stored', async () => {
		await open(Promise.resolve(HOME));
		await expect.element(city()).toHaveValue('Zorvale, Quenmarch');
		await press();
		await said('3 players found');
		expect(search.mock.calls[0][0]).toEqual({ region: 'Quenmarch', city: 'Zorvale', q: '' });
	});

	it('searches the region when the account holds no city', async () => {
		await open(Promise.resolve({ region: 'Quenmarch', city: '' }));
		await expect.element(city()).toHaveValue('Quenmarch');
		expect(lookIn().elements()).toHaveLength(0);
		await press();
		await said('3 players found');
		expect(search.mock.calls[0][0]).toEqual({ region: 'Quenmarch', city: '', q: '' });
	});

	it('leaves the field empty with no region, and after a failed read, with no error', async () => {
		await open(Promise.resolve({ region: '', city: 'Brindlequay' }));
		await expect.element(city()).toHaveValue('');
		await cleanup();
		await open(Promise.reject(new Error('no')));
		await expect.element(city()).toHaveValue('');
		expect(page.getByRole('alert').elements()).toHaveLength(0);
	});

	it('never overwrites what was typed, even when it was cleared again', async () => {
		let arrive: (own: typeof HOME) => void = () => {};
		await open(new Promise((resolve) => (arrive = resolve)));
		await city().fill('A');
		await city().fill('');
		arrive(HOME);
		await new Promise((done) => setTimeout(done, 50));
		await expect.element(city()).toHaveValue('');
	});
});

describe('a press that cannot be sent', () => {
	it('drops the error when the own place comes in after the press', async () => {
		let arrive: (own: typeof HOME) => void = () => {};
		await open(new Promise((resolve) => (arrive = resolve)));
		await press();
		await expect.element(city()).toHaveAccessibleDescription('Choose a city from the list.');
		arrive(HOME);
		await expect.element(city()).toHaveValue('Zorvale, Quenmarch');
		await expect.element(city()).toHaveAccessibleDescription('');
		await expect.element(city()).not.toHaveAttribute('aria-invalid');
	});

	it('asks for a city from the list, at the field', async () => {
		await open();
		await city().fill('Aus');
		// Search is pressed with the list open.
		await expect.element(page.getByRole('option', { name: AUSTIN.label })).toBeVisible();
		await press();
		await expect.element(city()).toHaveAccessibleDescription('Choose a city from the list.');
		await expect.element(city()).toHaveFocus();
		expect(search).not.toHaveBeenCalled();
		// New text takes the message away.
		await city().fill('Aust');
		await expect.element(city()).toHaveAccessibleDescription('');
	});

	it('says that a city with no region cannot be searched', async () => {
		await open();
		await pick(BERLIN.label);
		expect(lookIn().elements()).toHaveLength(0);
		await press();
		await expect
			.element(city())
			.toHaveAccessibleDescription(
				"We can't search this city, because the list gives no region for it. Choose another city."
			);
		await expect.element(city()).toHaveFocus();
		expect(search).not.toHaveBeenCalled();
	});

	it.each([
		['ki', 'Type at least 3 letters of a name, or leave it empty.'],
		['P-7K3M', 'To find a player by OPEN Code, search by name or OPEN Code.']
	])('refuses the name %s', async (text, message) => {
		await open(Promise.resolve(HOME), text);
		await expect.element(name()).toHaveValue(text);
		await press();
		await expect.element(name()).toHaveAccessibleDescription(message);
		await expect.element(name()).toHaveFocus();
		expect(search).not.toHaveBeenCalled();
		await name().fill('');
		await expect.element(name()).toHaveAccessibleDescription('');
	});
});

describe('the results of a search by place', () => {
	it('shows each player with the place, the rating and its level, under one label', async () => {
		await open(Promise.resolve(HOME));
		await press();
		const list = page.getByRole('list', { name: 'Players in Zorvale, Quenmarch' });
		await expect.element(list.getByRole('listitem').nth(2)).toBeVisible();
		const row = list.getByRole('listitem').first();
		await expect
			.element(row)
			.toHaveTextContent('MP Made-up Player 1 Austin, Texas Doubles 3.50 Building');
		await expect.element(row.getByRole('img', { name: /^Reliability: / })).toBeVisible();
		expect(
			page.getByRole('button', { name: 'Pilot rating, what this means' }).elements()
		).toHaveLength(1);
		await expect
			.element(page.getByText('A search by place lists at most 200 players.'))
			.toBeVisible();
	});

	it('has no label when no rating shown is a demonstration', async () => {
		const answer = pageOf(1) as Extract<PlaceResult, { ok: true }>;
		search.mockResolvedValue({ ...answer, items: [{ ...answer.items[0], ratings: undefined }] });
		await open(Promise.resolve(HOME));
		await press();
		await said('1 player found');
		expect(page.getByRole('button', { name: /Pilot rating/ }).elements()).toHaveLength(0);
	});

	it('adds a page on Show more and moves focus to its first row', async () => {
		search.mockResolvedValueOnce(pageOf(20, true)).mockResolvedValueOnce(pageOf(4, false, 20));
		await open(Promise.resolve(HOME));
		await press();
		await said('First 20 players');
		const more = page.getByRole('button', { name: 'Show more' });
		await more.click();
		await said('24 players found');
		expect(search.mock.calls[1][0]).toMatchObject({ offset: 20 });
		await expect.element(page.getByRole('link', { name: /Made-up Player 21/ })).toHaveFocus();
		expect(more.elements()).toHaveLength(0);
	});

	it('keeps the rows when Show more fails, and says why', async () => {
		search
			.mockResolvedValueOnce(pageOf(20, true))
			.mockResolvedValueOnce({ ok: false, kind: 'throttled', retryAfter: 18_000 });
		await open(Promise.resolve(HOME));
		await press();
		await page.getByRole('button', { name: 'Show more' }).click();
		const alert = page.getByRole('alert');
		await expect
			.element(alert)
			.toHaveTextContent("More players didn't load. Too many searches. Try again in 5 hours.");
		expect(page.getByRole('listitem').elements()).toHaveLength(20);
		await expect.element(page.getByRole('button', { name: 'Show more' })).toHaveFocus();
	});

	it('says that nobody was found, with no invite', async () => {
		search.mockResolvedValue(pageOf(0));
		await open(Promise.resolve(HOME), 'kit');
		await press();
		await said(
			'No players found for that name in Zorvale, Quenmarch. Check the spelling, or leave the name empty.'
		);
		await name().fill('');
		await press();
		await said('No players found for Zorvale, Quenmarch. Try all of Quenmarch, or another place.');
		expect(page.getByRole('button', { name: /invite/i }).elements()).toHaveLength(0);
		expect(page.getByRole('heading', { level: 2 }).elements()).toHaveLength(0);
	});

	it.each<[SearchFailure, string]>([
		['throttled', 'Too many searches. Try again in 5 hours.'],
		['offline', "We can't reach the server. Check your connection and try again."],
		['signed-out', "You're signed out. Sign in again to search."]
	])('says why a search failed: %s', async (kind, message) => {
		search.mockResolvedValue({ ok: false, kind, retryAfter: 18_000 });
		await open(Promise.resolve(HOME));
		await press();
		await said(message);
	});

	it('does not read as a total once the backend has sent its 200 players', async () => {
		search.mockResolvedValue(pageOf(200));
		await open(Promise.resolve(HOME));
		await press();
		await said('First 200 players');
	});

	it('sends the same search once while it is out, however often it is pressed', async () => {
		let answer: (result: PlaceResult) => void = () => {};
		search.mockImplementation(() => new Promise((resolve) => (answer = resolve)));
		await open(Promise.resolve(HOME), 'made');
		await expect.element(city()).toHaveValue('Zorvale, Quenmarch');
		await name().click();
		await userEvent.keyboard('{Enter}{Enter}');
		await press();
		await said('Searching…');
		expect(search).toHaveBeenCalledOnce();
		expect(search.mock.calls[0][1]?.signal?.aborted).toBe(false);

		// Another search wins at once.
		await lookIn().selectOptions('All of Quenmarch');
		await press();
		expect(search).toHaveBeenCalledTimes(2);
		expect(search.mock.calls[0][1]?.signal?.aborted).toBe(true);

		// Once the answer is in, the same search can be sent again.
		answer(pageOf(3));
		await said('3 players found');
		await press();
		expect(search).toHaveBeenCalledTimes(3);
	});

	it('says that it is searching, and cancels the read when the page goes', async () => {
		search.mockReturnValue(new Promise(() => {}));
		const screen = await open(Promise.resolve(HOME));
		await press();
		await said('Searching…');
		await screen.unmount();
		expect(search.mock.calls[0][1]?.signal?.aborted).toBe(true);
	});

	it('says where the player chooses to be found, before and after a search', async () => {
		await open(Promise.resolve(HOME));
		const line = page.getByText(
			'You choose whether other players find you this way in Privacy settings.'
		);
		await expect.element(line).toBeVisible();
		await press();
		await said('3 players found');
		await expect.element(line).toBeVisible();
		await expect
			.element(page.getByRole('link', { name: 'Privacy settings' }))
			.toHaveAttribute('href', '/profile/privacy');
	});
});
