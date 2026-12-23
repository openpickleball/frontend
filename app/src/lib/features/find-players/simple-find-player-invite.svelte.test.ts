/** Simple view's Find a player offers to invite a friend when nobody has the name (frontend#899). */
import { describe, expect, it } from 'vitest';
import { page } from 'vitest/browser';
import type { SearchResult } from './search.js';
import { KIT, openSearch } from './testing/simple-find.js';

const HELP = 'Not on OPEN yet? They need an account before you can find them here.';
const invite = () => page.getByRole('button', { name: 'Invite them to OPEN' });

describe('the invite in Simple Find a player', () => {
	it('shows when nobody has the name, with focus on the field and its error', async () => {
		const { box, press } = await openSearch();
		await box.fill('zzqx');
		await press();
		await expect.element(invite()).toBeVisible();
		await expect.element(page.getByText(HELP, { exact: true })).toBeVisible();
		await expect.element(page.getByRole('status')).toHaveTextContent(HELP);
		await expect.element(box).toHaveFocus();
	});

	it('goes when a search is too short', async () => {
		const { box, press } = await openSearch();
		await box.fill('zzqx');
		await press();
		await expect.element(invite()).toBeVisible();
		await box.fill('z');
		await press();
		await expect.element(invite()).not.toBeInTheDocument();
	});

	it.each([
		['too many searches', { ok: false, kind: 'throttled', retryAfter: 20 }, /Too many searches/],
		['no connection', { ok: false, kind: 'offline', retryAfter: null }, /can't reach the server/],
		['a sign out', { ok: false, kind: 'signed-out', retryAfter: null }, /signed out/],
		['new terms to accept', { ok: false, kind: 'held', retryAfter: null }, /updated terms/],
		['any other failure', { ok: false, kind: 'other', retryAfter: null }, /couldn't search/]
	] as [string, SearchResult, RegExp][])('does not show after %s', async (_, answer, message) => {
		const { box, press } = await openSearch(answer);
		await box.fill('zzqx');
		await press();
		await expect.element(page.getByText(message)).toBeVisible();
		expect(invite().elements()).toHaveLength(0);
	});

	it.each([
		['a code no player has', KIT, /No player has that OPEN Code/],
		['part of a code', KIT.slice(0, 6), /Enter the whole OPEN Code/]
	])('does not show for %s', async (_, text, message) => {
		const { box, press } = await openSearch();
		await box.fill(text);
		await press();
		await expect.element(page.getByText(message)).toBeVisible();
		expect(invite().elements()).toHaveLength(0);
	});
});
