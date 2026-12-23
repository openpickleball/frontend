/**
 * The invite for a friend in the record form's player slot (frontend#899). It is in the page under
 * the box, so it outlives the box's focus, which a tap on it, a Tab and the share menu all take.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page, userEvent } from 'vitest/browser';
import type { PlayerCode } from '#lib/domain/index.js';
import { PLAYERS } from '#lib/mocks/fixtures.js';
import type { SearchFn, SearchResult } from '#lib/features/find-players/index.js';
import '../../../../routes/layout.css'; // eslint-disable-line boundaries/dependencies -- a test of real taps needs the app styles
import PlayerSlot from './player-slot.svelte';

const NOBODY: SearchResult = { ok: true, items: [] };
const EMPTY = 'No players found. Check the spelling or enter their OPEN Code.';
const HELP =
	"Not on OPEN yet? They need an account before you can add them. The players and scores you've entered stay here until you close the app or sign out, so you can come back and finish.";
const bea = PLAYERS.find((p) => p.key === 'bea')!;
const kit = PLAYERS.find((p) => p.key === 'kit')!;
const BEA: SearchResult = {
	ok: true,
	items: [{ code: bea.code as PlayerCode, name: bea.displayName }]
};

afterEach(() => {
	for (const name of ['share', 'canShare']) Reflect.deleteProperty(navigator, name);
});

async function setup(
	answer: SearchResult | SearchFn = NOBODY,
	more: { invite?: boolean; exclude?: string[]; error?: string } = {}
) {
	const oncommit = vi.fn();
	const share = vi.fn(async (data: ShareData) => void data);
	Object.defineProperty(navigator, 'share', { configurable: true, value: share });
	Object.defineProperty(navigator, 'canShare', { configurable: true, value: () => true });
	await render(PlayerSlot, {
		id: 'partner',
		label: 'Your partner',
		code: null,
		invite: true,
		search: typeof answer === 'function' ? answer : async () => answer,
		oncommit,
		onremove: () => {},
		...more
	});
	return { oncommit, share };
}

const box = () => page.getByRole('combobox', { name: 'Your partner' });
const invite = () => page.getByRole('button', { name: 'Invite them to OPEN' });
const status = () => page.getByTestId('search-status');
const note = () => page.getByTestId('search-note');

/** Focus something else, as a tap on another field does. */
async function leave() {
	(box().element() as HTMLElement).blur();
	await expect.element(box()).not.toHaveFocus();
}

describe('the invite in a player slot', () => {
	it('shows in the page when nobody has the name, and is read out', async () => {
		await setup();
		await box().fill('zzqx');
		await expect.element(invite()).toBeVisible();
		await expect.element(page.getByText(HELP, { exact: true })).toBeVisible();
		await expect.element(status()).toHaveTextContent(`${EMPTY} ${HELP}`);
		// The message is in the page, not in the note that floats over what is below the box.
		expect(note().elements()).toHaveLength(0);
	});

	it('takes a real press from the focused box, and stays, with no error for the box', async () => {
		const { oncommit, share } = await setup();
		await box().fill('zzqx');
		await expect.element(box()).toHaveFocus();
		await invite().click();
		expect(share).toHaveBeenCalledTimes(1);
		expect(JSON.stringify(share.mock.calls)).not.toContain('zzqx');
		await expect.element(invite()).toBeVisible();
		await expect.element(invite()).toHaveFocus();
		expect(oncommit).not.toHaveBeenCalled();
	});

	it('is the next Tab stop, and works by keyboard', async () => {
		const { oncommit, share } = await setup();
		await box().fill('zzqx');
		await expect.element(invite()).toBeVisible();
		await userEvent.keyboard('{Tab}');
		await expect.element(invite()).toHaveFocus();
		await userEvent.keyboard('{Enter}');
		expect(share).toHaveBeenCalledTimes(1);
		expect(oncommit).not.toHaveBeenCalled();
	});

	it('stays while the window has no focus, as under a share menu', async () => {
		const { oncommit } = await setup();
		await box().fill('zzqx');
		await expect.element(invite()).toBeVisible();
		await leave();
		await expect.element(invite()).toBeVisible();
		expect(oncommit).not.toHaveBeenCalled();
	});

	it('goes when the text is cleared, or too short to search', async () => {
		await setup();
		await box().fill('zzqx');
		await expect.element(invite()).toBeVisible();
		await box().fill('zz');
		await expect.element(invite()).not.toBeInTheDocument();
	});

	it('gives way to the list when the next text finds somebody', async () => {
		await setup(async (text) => (text === 'bea' ? BEA : NOBODY));
		await box().fill('zzqx');
		await expect.element(invite()).toBeVisible();
		await box().fill('bea');
		await expect.element(page.getByRole('option', { name: /Bea Marlowe/ })).toBeVisible();
		expect(invite().elements()).toHaveLength(0);
	});

	it('still checks a code typed after it when the player leaves the box', async () => {
		const { oncommit } = await setup();
		await box().fill('zzqx');
		await expect.element(invite()).toBeVisible();
		await box().fill(kit.code.replaceAll('0', 'O'));
		await leave();
		expect(oncommit).toHaveBeenCalledTimes(1);
	});

	it('does not open under another field, but when the player is back in the box', async () => {
		let answer: (result: SearchResult) => void = () => {};
		const { oncommit } = await setup(() => new Promise((done) => (answer = done)));
		await box().fill('zzqx');
		await expect.element(note()).toHaveTextContent('Searching…');
		await leave();
		expect(oncommit).toHaveBeenCalledTimes(1);
		answer(NOBODY);
		await new Promise((done) => setTimeout(done, 100));
		expect(invite().elements()).toHaveLength(0);
		(box().element() as HTMLElement).focus();
		await expect.element(invite()).toBeVisible();
	});

	// A new search can be out when the player leaves the box for the button.
	it('checks the box when a late answer closes it after the player left', async () => {
		let answer: (result: SearchResult) => void = () => {};
		const { oncommit } = await setup((text) =>
			text === 'zzqx' ? Promise.resolve(NOBODY) : new Promise((done) => (answer = done))
		);
		await box().fill('zzqx');
		await expect.element(invite()).toBeVisible();
		await box().fill('bea');
		await vi.waitFor(() => expect(status().element().textContent.trim()).toBe(''));
		await leave();
		expect(oncommit).not.toHaveBeenCalled();
		answer(BEA);
		await expect.element(invite()).not.toBeInTheDocument();
		expect(oncommit).toHaveBeenCalledTimes(1);
	});

	it('gives focus back to the box when a late answer closes it under the player', async () => {
		let answer: (result: SearchResult) => void = () => {};
		await setup((text) =>
			text === 'zzqx' ? Promise.resolve(NOBODY) : new Promise((done) => (answer = done))
		);
		await box().fill('zzqx');
		await expect.element(invite()).toBeVisible();
		await box().fill('bea');
		await vi.waitFor(() => expect(status().element().textContent.trim()).toBe(''));
		(invite().element() as HTMLElement).focus();
		answer(BEA);
		await expect.element(box()).toHaveFocus();
		await expect.element(page.getByRole('option', { name: /Bea Marlowe/ })).toBeVisible();
	});

	it('shows an error of the box as before', async () => {
		await setup(NOBODY, { error: 'Pick a player from the list, or enter their OPEN Code.' });
		await box().fill('zzqx');
		await expect.element(invite()).toBeVisible();
		await expect.element(page.getByText(/^Pick a player from the list/)).toBeVisible();
	});

	it.each([
		['too many searches', { ok: false, kind: 'throttled', retryAfter: 20 }, /^Too many searches/],
		['no connection', { ok: false, kind: 'offline', retryAfter: null }, /^We can't reach/],
		['a sign out', { ok: false, kind: 'signed-out', retryAfter: null }, /^You're signed out/],
		['new terms to accept', { ok: false, kind: 'held', retryAfter: null }, /updated terms/],
		['any other failure', { ok: false, kind: 'other', retryAfter: null }, /^We couldn't search/]
	] as [string, SearchResult, RegExp][])('does not show after %s', async (_, answer, message) => {
		await setup(answer);
		await box().fill('zzqx');
		await expect.element(note().getByText(message)).toBeVisible();
		expect(invite().elements()).toHaveLength(0);
	});

	it('does not show when everybody found is in the match already', async () => {
		await setup(BEA, { exclude: [bea.code] });
		await box().fill('bea');
		await expect.element(note()).toHaveTextContent('That player is already in this match.');
		expect(invite().elements()).toHaveLength(0);
	});

	it('is only for a slot that asks for it', async () => {
		const { oncommit } = await setup(NOBODY, { invite: false });
		await box().fill('zzqx');
		await expect.element(note()).toHaveTextContent(EMPTY);
		await expect.element(status()).toHaveTextContent(EMPTY);
		expect(invite().elements()).toHaveLength(0);
		await leave();
		expect(oncommit).toHaveBeenCalledTimes(1);
	});
});
