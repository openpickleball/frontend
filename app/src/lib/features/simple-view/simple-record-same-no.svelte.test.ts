/** After "No, it's the same match" in Simple view, nothing else is sent (frontend#761). */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { buildCode, type Match, type MatchCode } from '#lib/domain/index.js';
import { session } from '#lib/features/auth/index.js';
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

const EARLIER = buildCode('match', 'MAT3333CCCC') as MatchCode;
const earlier = (): Match => ({ ...playedWith('oren', 'bea', 'kit'), code: EARLIER });

describe('No, it is the same match', () => {
	it('makes both answers do nothing until the page leaves', async () => {
		const opened = await openRecord({
			draft: fullDraft(),
			answers: [{ ask: [earlier()] }, recorded()]
		});
		await button('Check the match').click();
		await button('Yes, send the match').click();
		await expect.element(h1('Did you play these teams again?')).toBeVisible();
		// The page's goto to the match is still on its way: the step stays a moment.
		await button("No, it's the same match").click();
		expect(opened.onsame).toHaveBeenCalledWith(EARLIER);
		// The browser test's click waits for an enabled button; a real tap reaches this one.
		(button('Yes, we played again').element() as HTMLElement).click();
		await new Promise((done) => setTimeout(done, 50));
		expect(opened.submit).toHaveBeenCalledOnce();
		expect(opened.onrecorded).not.toHaveBeenCalled();
		// The browser test's click waits for an enabled button; a real tap reaches this one.
		(button("No, it's the same match").element() as HTMLElement).click();
		expect(opened.onsame).toHaveBeenCalledOnce();
		await expect.element(button('Yes, we played again')).toHaveAttribute('aria-disabled', 'true');
	});
});
