/** The steps of Simple view's record form in the browser's history (frontend#761). */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { page } from 'vitest/browser';
import { session } from '#lib/features/auth/index.js';
import { back, depth, fakePage, reload } from './simple-record-history.svelte.js';
import {
	ME,
	button,
	fullDraft,
	group,
	h1,
	nameOf,
	openRecord,
	recorded
} from './simple-record-testing.js';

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

describe('steps in the history', () => {
	it('goes back one step with the phone back button, from each step', async () => {
		await openRecord({ draft: fullDraft() });
		await button('Other rules').click();
		await expect.element(h1('Other rules')).toBeVisible();
		back();
		await expect.element(h1('Record a match')).toBeVisible();
		await button('Check the match').click();
		await expect.element(h1('Send this match?')).toBeVisible();
		back();
		await expect.element(h1('Record a match')).toBeVisible();
		await expect.element(group('Your partner').getByText(nameOf('oren'))).toBeVisible();
	});

	it('No, change something first goes back to the form', async () => {
		await openRecord({ draft: fullDraft() });
		await button('Check the match').click();
		await button('No, change something first').click();
		await expect.element(h1('Record a match')).toBeVisible();
		expect(depth()).toBe(2);
		expect(fakePage.state.simpleRecord).toBeUndefined();
	});

	it('shows a blank form on back from Match sent, which sends nothing again', async () => {
		const { submit } = await openRecord({ draft: fullDraft(), answers: [recorded()] });
		await button('Check the match').click();
		await button('Yes, send the match').click();
		await expect.element(h1('Match sent')).toBeVisible();
		back();
		await expect.element(h1('Record a match')).toBeVisible();
		await expect
			.element(group('Your partner').getByRole('button', { name: 'Someone else' }))
			.toBeVisible();
		expect(submit).toHaveBeenCalledOnce();
	});

	it('shows the form with the kept draft after a reload on any step', async () => {
		const { drafts } = await openRecord({ draft: fullDraft() });
		await button('Check the match').click();
		await expect.element(h1('Send this match?')).toBeVisible();
		reload();
		await expect.element(h1('Record a match')).toBeVisible();
		expect(drafts.store.read(ME)?.partner.name).toBe(nameOf('oren'));
		await group('Your partner').getByRole('button', { name: 'Change this player' }).click();
		await group('Your partner').getByRole('button', { name: 'Someone else' }).click();
		await expect.element(h1('Choose your partner')).toBeVisible();
		reload();
		await expect.element(h1('Record a match')).toBeVisible();
	});

	it('starts each new step at the top of the page', async () => {
		await openRecord({ draft: fullDraft() });
		window.scrollTo({ top: 400, behavior: 'instant' });
		await button('Check the match').click();
		await expect.element(h1('Send this match?')).toBeVisible();
		await vi.waitFor(() => expect(window.scrollY).toBe(0));
		void page;
	});
});
