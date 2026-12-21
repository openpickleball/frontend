/** A send that lands while the player is leaving /record in Simple view (frontend#761). */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AppError } from '#lib/api/index.js';
import { session } from '#lib/features/auth/index.js';
import type { SubmitAnswer } from '#lib/features/record-match/index.js';
import { fakeNavigating, fakePage, gotos } from './simple-record-history.svelte.js';
import { button, fullDraft, h1, openRecord, recorded } from './simple-record-testing.js';

// The router and the page state are stand-ins: `simple-record-history` keeps a made-up history.
vi.mock('$app/navigation', async () => ({
	goto: (await import('./simple-record-history.svelte.js')).fakeGoto
}));
vi.mock('$app/state', async () => {
	const history = await import('./simple-record-history.svelte.js');
	return { page: history.fakePage, navigating: history.fakeNavigating };
});
vi.mock('./step-back.js', async () => ({
	stepBack: (await import('./simple-record-history.svelte.js')).back
}));

afterEach(() => session.reset());

/** Yes pressed, then "Back to Home" before the answer lands. */
async function sendThenHeadHome() {
	const opened = await openRecord({ draft: fullDraft() });
	let land!: (answer: SubmitAnswer) => void;
	let fail!: (cause: unknown) => void;
	opened.submit.mockImplementationOnce(
		() =>
			new Promise<SubmitAnswer>((resolve, reject) => {
				land = resolve;
				fail = reject;
			})
	);
	await button('Check the match').click();
	await expect.element(h1('Send this match?')).toBeVisible();
	await button('Yes, send the match').click();
	await expect.element(button('Sending…')).toBeVisible();
	fakeNavigating.to = { url: new URL('http://localhost/') };
	const before = gotos.length;
	return { ...opened, land, fail, before };
}

describe('a send that lands while the player is leaving', () => {
	it('records the match but leaves the navigation to Home alone', async () => {
		const opened = await sendThenHeadHome();
		opened.land(recorded());
		await vi.waitFor(() => expect(opened.onrecorded).toHaveBeenCalledWith(recorded()));
		await new Promise((done) => setTimeout(done, 50));
		expect(opened.drafts.items.size).toBe(0);
		expect(gotos.slice(opened.before)).toEqual([]);
		expect(fakePage.state.simpleRecord).toEqual({ step: 'ask' });
	});

	it('queues the match but leaves the navigation to Home alone', async () => {
		const opened = await sendThenHeadHome();
		opened.fail(
			new AppError({
				kind: 'network',
				status: null,
				code: 'network',
				message: 'Offline.',
				fields: {}
			})
		);
		await vi.waitFor(() => expect(opened.onqueued).toHaveBeenCalledOnce());
		await new Promise((done) => setTimeout(done, 50));
		expect(opened.drafts.items.size).toBe(0);
		expect(gotos.slice(opened.before)).toEqual([]);
	});

	it('leaves the navigation alone when the send fails', async () => {
		const opened = await sendThenHeadHome();
		opened.fail(
			new AppError({ kind: 'server', status: 500, code: 'server', message: 'Made-up.', fields: {} })
		);
		await new Promise((done) => setTimeout(done, 100));
		expect(gotos.slice(opened.before)).toEqual([]);
		expect(document.activeElement?.id).not.toBe('record-problem');
	});
});
