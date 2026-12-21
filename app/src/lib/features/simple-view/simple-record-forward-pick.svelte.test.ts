/** "Change this player" on a stale Someone else entry in Simple view (frontend#761). */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { session } from '#lib/features/auth/index.js';
import { fakePage, forward } from './simple-record-history.svelte.js';
import { code, finds, group, h1, nameOf, openRecord } from './simple-record-testing.js';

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

const bea = { code: code('bea'), name: nameOf('bea'), city: 'Zorvale', region: 'Quenmarch' };

describe('Forward to a pick that is done', () => {
	it('Change this player leaves the player on the form, focus on the first choice', async () => {
		await openRecord({ search: finds(bea) });
		const partner = group('Your partner');
		await partner.getByRole('button', { name: 'Someone else' }).click();
		await userEvent.fill(page.getByRole('textbox', { name: 'Name or OPEN code' }), 'Bea');
		await page.getByRole('button', { name: `${nameOf('bea')} Zorvale, Quenmarch` }).click();
		await expect.element(h1('Record a match')).toBeVisible();

		forward();
		expect(fakePage.state.simpleRecord).toEqual({ step: 'pick', slot: 'partner' });
		await expect.element(h1('Record a match')).toBeVisible();
		await partner.getByRole('button', { name: 'Change this player' }).click();
		await expect.element(partner.getByRole('button', { name: 'Someone else' })).toHaveFocus();
		await expect.element(h1('Record a match')).toBeVisible();
		expect(page.getByRole('heading', { name: 'Choose your partner' }).elements()).toHaveLength(0);
	});
});
