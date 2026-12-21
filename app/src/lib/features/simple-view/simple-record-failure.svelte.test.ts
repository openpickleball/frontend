/** A failed send in Simple view shows on the step that is showing when it lands (frontend#761). */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { page } from 'vitest/browser';
import { AppError } from '#lib/api/index.js';
import { buildCode, type Match, type MatchCode } from '#lib/domain/index.js';
import { session } from '#lib/features/auth/index.js';
import type { SubmitAnswer } from '#lib/features/record-match/index.js';
import { back } from './simple-record-history.svelte.js';
import { button, fullDraft, h1, openRecord, playedWith } from './simple-record-testing.js';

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

describe('a failed send', () => {
	it('shows and takes focus after a failed Yes on the same teams question', async () => {
		const opened = await openRecord({ draft: fullDraft(), answers: [{ ask: [earlier()] }] });
		await button('Check the match').click();
		await button('Yes, send the match').click();
		await expect.element(h1('Did you play these teams again?')).toBeVisible();
		opened.submit.mockRejectedValueOnce(trouble());
		await button('Yes, we played again').click();
		await expect.element(page.getByText(TROUBLE)).toBeVisible();
		await expect.element(page.getByTestId('record-problem')).toHaveFocus();
	});

	it('shows and takes focus when it lands after the player went back', async () => {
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
		fail(trouble());
		await expect.element(page.getByText(TROUBLE)).toBeVisible();
		await expect.element(page.getByTestId('record-problem')).toHaveFocus();
	});
});
