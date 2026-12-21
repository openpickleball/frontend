/** A failed Yes on the same teams question shows on that question, and Yes tries again (frontend#761). */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { page } from 'vitest/browser';
import { AppError } from '#lib/api/index.js';
import { buildCode, type Match, type MatchCode } from '#lib/domain/index.js';
import { session } from '#lib/features/auth/index.js';
import { fakePage } from './simple-record-history.svelte.js';
import {
	button,
	fullDraft,
	h1,
	openRecord,
	playedWith,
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

const TROUBLE = 'Made-up trouble on the server.';
const trouble = () =>
	new AppError({ kind: 'server', status: 500, code: 'server', message: TROUBLE, fields: {} });
const EARLIER = buildCode('match', 'MAT3333CCCC') as MatchCode;
const earlier = (): Match => ({ ...playedWith('oren', 'bea', 'kit'), code: EARLIER });
const QUESTION = 'Did you play these teams again?';

async function failedYes() {
	const opened = await openRecord({
		draft: fullDraft(),
		answers: [{ ask: [earlier()] }, recorded()]
	});
	await button('Check the match').click();
	await button('Yes, send the match').click();
	await expect.element(h1(QUESTION)).toBeVisible();
	opened.submit.mockRejectedValueOnce(trouble());
	await button('Yes, we played again').click();
	await expect.element(page.getByText(TROUBLE)).toBeVisible();
	return opened;
}

describe('a failed Yes on the same teams question', () => {
	it('stays on the question, with the failure on it and focus on the failure', async () => {
		await failedYes();
		await expect.element(h1(QUESTION)).toBeVisible();
		await expect.element(h1('Record a match')).not.toBeInTheDocument();
		expect(fakePage.state.simpleRecord).toEqual({ step: 'same' });
		await expect.element(page.getByTestId('record-problem')).toHaveFocus();
		await expect.element(button('Yes, we played again')).toBeVisible();
	});

	it('sends again with Yes, naming the same earlier match', async () => {
		const opened = await failedYes();
		await button('Yes, we played again').click();
		await expect.poll(() => opened.onrecorded.mock.calls.length).toBe(1);
		expect(opened.submit.mock.calls.map((call) => call[2]?.separateFrom)).toEqual([
			[],
			[EARLIER],
			[EARLIER]
		]);
	});

	it('still opens the earlier match with No', async () => {
		const opened = await failedYes();
		await button("No, it's the same match").click();
		await expect.poll(() => opened.onsame.mock.calls.length).toBe(1);
		expect(opened.onsame.mock.calls[0][0]).toBe(EARLIER);
		expect(opened.submit).toHaveBeenCalledTimes(2);
	});
});
