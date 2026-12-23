/** "Someone else" in Simple view's record form (frontend#761): by name or by OPEN code. */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { session } from '#lib/features/auth/index.js';
import { INVITE_HELP } from '#lib/features/find-players/index.js';
import { fakePage } from './simple-record-history.svelte.js';
import { button, code, finds, group, h1, nameOf, openRecord } from './simple-record-testing.js';

// The router and the page state are stand-ins: `simple-record-history` keeps a made-up history.
vi.mock('$app/navigation', async () => ({
	goto: (await import('./simple-record-history.svelte.js')).fakeGoto
}));
vi.mock('$app/state', async () => ({
	page: (await import('./simple-record-history.svelte.js')).fakePage
}));
vi.mock('./step-back.js', async () => ({
	stepBack: (await import('./simple-record-history.svelte.js')).back
}));

afterEach(() => session.reset());

const field = () => page.getByRole('textbox', { name: 'Name or OPEN Code' });
const bea = { code: code('bea'), name: nameOf('bea'), city: 'Zorvale', region: 'Quenmarch' };

async function openPicker(slot: string, options: Parameters<typeof openRecord>[0] = {}) {
	const opened = await openRecord(options);
	await group(slot).getByRole('button', { name: 'Someone else' }).click();
	return opened;
}

describe('Someone else', () => {
	it('is a page of its own for the slot, focus on its title', async () => {
		await openPicker('Other team, first player');
		const title = h1('Choose the first player on the other team');
		await expect.element(title).toHaveFocus();
		expect(fakePage.state.simpleRecord).toEqual({ step: 'pick', slot: 'opponent-0' });
	});

	it('finds players by name, and a pick fills the slot and goes back to it', async () => {
		await openPicker('Your partner', { search: finds(bea) });
		await expect.element(h1('Choose your partner')).toBeVisible();
		await userEvent.fill(field(), 'Bea');
		const hit = page.getByRole('button', { name: `${nameOf('bea')} Zorvale, Quenmarch` });
		await expect.element(hit).toBeVisible();
		await expect.element(page.getByRole('status')).toHaveTextContent('1 player found.');
		await hit.click();
		await expect.element(h1('Record a match')).toBeVisible();
		const partner = group('Your partner');
		await expect.element(partner.getByText(nameOf('bea'), { exact: true })).toBeVisible();
		await expect.element(partner.getByRole('button', { name: 'Change this player' })).toHaveFocus();
		expect(fakePage.state.simpleRecord).toBeUndefined();
	});

	it('says the search engine words when nobody is found', async () => {
		await openPicker('Your partner');
		await userEvent.fill(field(), 'Nobody here');
		await expect
			.element(page.getByRole('status'))
			.toHaveTextContent(
				`No players found. Check the spelling or enter their OPEN Code. ${INVITE_HELP.record}`
			);
	});

	it('takes a whole code even when it can not be looked up', async () => {
		const lookup = vi.fn(async () => ({
			ok: false as const,
			kind: 'offline' as const,
			retryAfter: null
		}));
		await openPicker('Other team, second player', { lookup });
		await userEvent.fill(field(), code('kit'));
		await button('Use this code').click();
		await expect.element(h1('Record a match')).toBeVisible();
		const slot = group('Other team, second player');
		await expect.element(slot.getByText(code('kit'), { exact: true })).toBeVisible();
	});

	it('refuses a player already in the match on the page', async () => {
		await openPicker('Your partner');
		await userEvent.fill(field(), code('tamsin'));
		await button('Use this code').click();
		await expect.element(page.getByText('This player is already in the match.')).toBeVisible();
		await expect.element(h1('Choose your partner')).toBeVisible();
	});

	it('goes back without choosing', async () => {
		await openPicker('Your partner');
		await button('Go back without choosing').click();
		await expect.element(h1('Record a match')).toBeVisible();
		await expect
			.element(group('Your partner').getByRole('button', { name: 'Someone else' }))
			.toBeVisible();
	});
});
