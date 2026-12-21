/** Forward to "Send this match?" in Simple view needs a day that can be sent (frontend#761). */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { session } from '#lib/features/auth/index.js';
import { forward } from './simple-record-history.svelte.js';
import { button, fullDraft, h1, openRecord, radio } from './simple-record-testing.js';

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

async function checkedThenBack() {
	const opened = await openRecord({ draft: fullDraft() });
	await button('Check the match').click();
	await expect.element(h1('Send this match?')).toBeVisible();
	await button('No, change something first').click();
	await expect.element(h1('Record a match')).toBeVisible();
	await radio('Another day').click();
	return opened;
}

describe('forward to the send step', () => {
	it('stays on the form when Another day has no day', async () => {
		const { submit } = await checkedThenBack();
		forward();
		await expect.element(page.getByText('Choose the day you played.')).toBeVisible();
		await expect.element(h1('Record a match')).toBeVisible();
		expect(page.getByRole('button', { name: 'Yes, send the match' }).elements()).toHaveLength(0);
		expect(submit).not.toHaveBeenCalled();
	});

	it('stays on the form when the typed day cannot be read', async () => {
		await checkedThenBack();
		await radio('Earlier than that').click();
		await userEvent.fill(page.getByRole('textbox', { name: 'Type the day' }), 'Smarch 3');
		forward();
		await expect.element(page.getByText(/We couldn't read "Smarch 3"/)).toBeVisible();
		await expect.element(h1('Record a match')).toBeVisible();
		expect(page.getByRole('button', { name: 'Yes, send the match' }).elements()).toHaveLength(0);
	});
});
