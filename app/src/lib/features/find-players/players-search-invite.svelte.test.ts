/** Players search offers to invite a friend only when a name search finds nobody (frontend#899). */
import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import { PLAYERS } from '#lib/mocks/fixtures.js';
import type { SearchResult } from './search.js';
import PlayersSearch from './players-search.svelte';

const KIT = PLAYERS.find((p) => p.key === 'kit')!.code;
const NOBODY: SearchResult = { ok: true, items: [] };
const HELP = 'Not on OPEN yet? They need an account before you can find them here.';

const invite = () => page.getByRole('button', { name: 'Invite them to OPEN' });

async function find(text: string, answer: SearchResult = NOBODY) {
	const screen = await render(PlayersSearch, {
		search: async () => answer,
		lookup: async () => NOBODY
	});
	await screen.getByRole('searchbox', { name: 'Name or OPEN Code' }).fill(text);
	return screen;
}

describe('the invite in Players search', () => {
	it('shows when nobody has the name, and the status says so too', async () => {
		await find('zzqx');
		await expect.element(invite()).toBeVisible();
		await expect.element(page.getByText(HELP, { exact: true })).toBeVisible();
		await expect
			.element(page.getByRole('status'))
			.toHaveTextContent(`No players found. Check the spelling, or search by OPEN Code. ${HELP}`);
	});

	it('goes once the text changes', async () => {
		const screen = await find('zzqx');
		await expect.element(invite()).toBeVisible();
		await screen.getByRole('searchbox', { name: 'Name or OPEN Code' }).fill('zz');
		await expect.element(invite()).not.toBeInTheDocument();
	});

	it.each([
		['too many searches', { ok: false, kind: 'throttled', retryAfter: 20 }, /Too many searches/],
		['no connection', { ok: false, kind: 'offline', retryAfter: null }, /can't reach the server/],
		['a sign out', { ok: false, kind: 'signed-out', retryAfter: null }, /signed out/],
		['new terms to accept', { ok: false, kind: 'held', retryAfter: null }, /updated terms/],
		['any other failure', { ok: false, kind: 'other', retryAfter: null }, /couldn't search/]
	] as const)('does not show after %s', async (_, answer, message) => {
		await find('zzqx', answer);
		await expect.element(page.getByText(message)).toBeVisible();
		expect(invite().elements()).toHaveLength(0);
	});

	it.each([
		['a code no player has', KIT, 'No player has that OPEN Code.'],
		['part of a code', KIT.slice(0, 6), 'Enter the whole OPEN Code, like P-XXXX-XXXX.']
	])('does not show for %s', async (_, text, message) => {
		await find(text);
		await expect.element(page.getByText(message, { exact: true })).toBeVisible();
		expect(invite().elements()).toHaveLength(0);
	});
});
