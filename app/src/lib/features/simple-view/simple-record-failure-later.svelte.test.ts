/** A failure that lands on Other rules or Someone else waits for the form (frontend#761). */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { page } from 'vitest/browser';
import { AppError } from '#lib/api/index.js';
import { session } from '#lib/features/auth/index.js';
import type { SubmitAnswer } from '#lib/features/record-match/index.js';
import { back } from './simple-record-history.svelte.js';
import { button, fullDraft, group, h1, openRecord } from './simple-record-testing.js';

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

const TROUBLE = 'Made-up trouble on the server.';
const trouble = () =>
	new AppError({ kind: 'server', status: 500, code: 'server', message: TROUBLE, fields: {} });

/** Yes pressed, back on the form while it sends, and the failure held until the test lets it go. */
async function sendingThenBack() {
	const opened = await openRecord({ draft: fullDraft() });
	let fail!: (cause: unknown) => void;
	opened.submit.mockImplementationOnce(
		() => new Promise<SubmitAnswer>((_, reject) => (fail = reject))
	);
	await button('Check the match').click();
	await button('Yes, send the match').click();
	await expect.element(button('Sending…')).toBeVisible();
	back();
	await expect.element(h1('Record a match')).toBeVisible();
	return { ...opened, fail: () => fail(trouble()) };
}

describe('a failure that lands on another page of the form', () => {
	it('shows on the form after Other rules', async () => {
		const opened = await sendingThenBack();
		await button('Other rules').click();
		await expect.element(h1('Other rules')).toBeVisible();
		opened.fail();
		await new Promise((done) => setTimeout(done, 50));
		await button('Done').click();
		await expect.element(h1('Record a match')).toBeVisible();
		await expect.element(page.getByText(TROUBLE)).toBeVisible();
	});

	it('shows on the form after Someone else', async () => {
		const opened = await sendingThenBack();
		await group('Your partner').getByRole('button', { name: 'Change this player' }).click();
		await group('Your partner').getByRole('button', { name: 'Someone else' }).click();
		await expect.element(h1('Choose your partner')).toBeVisible();
		opened.fail();
		await new Promise((done) => setTimeout(done, 50));
		await button('Go back without choosing').click();
		await expect.element(h1('Record a match')).toBeVisible();
		await expect.element(page.getByText(TROUBLE)).toBeVisible();
	});
});
