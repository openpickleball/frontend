/** A send that lands after the player left /record in Simple view (frontend#761). */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AppError } from '#lib/api/index.js';
import { session } from '#lib/features/auth/index.js';
import type { SubmitAnswer } from '#lib/features/record-match/index.js';
import { button, fullDraft, h1, openRecord, recorded } from './simple-record-testing.js';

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

/** At "Send this match?" with Yes pressed, and the answer held until the test lets it land. */
async function sendingThenLeave() {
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
	expect(opened.drafts.items.size).toBe(1);
	// The player leaves, for example with the Simple layout's Back to Home.
	opened.screen.unmount();
	return { ...opened, land, fail };
}

describe('a send that lands after the player left', () => {
	it('still clears the draft and hands the recorded match to the page', async () => {
		const opened = await sendingThenLeave();
		opened.land(recorded());
		await vi.waitFor(() => expect(opened.onrecorded).toHaveBeenCalledWith(recorded()));
		expect(opened.drafts.items.size).toBe(0);
		expect(opened.onqueued).not.toHaveBeenCalled();
	});

	it('still clears the draft and tells the page a queued match is kept', async () => {
		const opened = await sendingThenLeave();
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
		expect(opened.drafts.items.size).toBe(0);
		expect(opened.onrecorded).not.toHaveBeenCalled();
	});
});
