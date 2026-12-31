/** Simple view says how many of OPEN's matches the player has played in, after the thanks (frontend#913). */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { page } from 'vitest/browser';
import { AppError } from '#lib/api/index.js';
import { session } from '#lib/features/auth/index.js';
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

const THANKS = 'Thanks for helping build OPEN.';
const LINE = "Not counting this one, you've played in 12 of the 3,430+ matches improving OPEN.";

/** Send a whole match. `refusal` is what the send meets instead of an answer. */
async function send(contribution: string | null, refusal?: AppError) {
	const opened = await openRecord({
		draft: fullDraft(),
		answers: [recorded()],
		contribution
	});
	if (refusal) opened.submit.mockRejectedValueOnce(refusal);
	await button('Check the match').click();
	await button('Yes, send the match').click();
	return opened;
}

describe('the line about matches contributed in Simple view', () => {
	it('follows the thanks in the same paragraph, and is read with the title', async () => {
		await send(LINE);
		await expect.element(h1('Match sent')).toHaveFocus();
		await expect.element(page.getByText(`${THANKS} ${LINE}`, { exact: true })).toBeVisible();
		await expect.element(h1('Match sent')).toHaveAccessibleDescription(`${THANKS} ${LINE}`);
	});

	it('stays as it was when the match was sent, whatever lands later', async () => {
		const { screen } = await send(null);
		await expect.element(h1('Match sent')).toBeVisible();
		await screen.rerender({ contribution: LINE });
		await expect.element(h1('Match sent')).toHaveAccessibleDescription(THANKS);
		await expect.element(page.getByText(/Not counting this one/)).not.toBeInTheDocument();
	});

	it('does not come with a match kept on the device', async () => {
		await send(
			LINE,
			new AppError({
				kind: 'network',
				status: null,
				code: 'network',
				message: 'Offline.',
				fields: {}
			})
		);
		await expect.element(h1('Match saved on this device')).toBeVisible();
		await expect.element(page.getByText(/Not counting this one/)).not.toBeInTheDocument();
	});
});
