/** No step flashes the form while a send's answer lands in Simple view (frontend#761). */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { buildCode, type Match, type MatchCode } from '#lib/domain/index.js';
import { session } from '#lib/features/auth/index.js';
import { kit } from './simple-record-history.svelte.js';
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
vi.mock('$app/state', async () => {
	const history = await import('./simple-record-history.svelte.js');
	return { page: history.fakePage, navigating: history.fakeNavigating };
});
vi.mock('./step-back.js', async () => ({
	stepBack: (await import('./simple-record-history.svelte.js')).back
}));

afterEach(() => session.reset());

const EARLIER = buildCode('match', 'MAT3333CCCC') as MatchCode;
const earlier = (): Match => ({ ...playedWith('oren', 'bea', 'kit'), code: EARLIER });

/** Every title the page shows, in order, from now on. */
function titles() {
	const seen: string[] = [];
	const read = () => {
		const title = document.querySelector('h1')?.textContent ?? '';
		if (seen.at(-1) !== title) seen.push(title);
	};
	const watch = new MutationObserver(read);
	watch.observe(document.body, { subtree: true, childList: true, characterData: true });
	read();
	return { seen, stop: () => watch.disconnect() };
}

describe('the step a send was pressed on', () => {
	it('stays until the ending after "Yes, we played again"', async () => {
		await openRecord({ draft: fullDraft(), answers: [{ ask: [earlier()] }, recorded()] });
		kit.strict = true;
		await button('Check the match').click();
		await button('Yes, send the match').click();
		await expect.element(h1('Did you play these teams again?')).toBeVisible();
		const shown = titles();
		await button('Yes, we played again').click();
		await expect.element(h1('Match sent')).toBeVisible();
		shown.stop();
		expect(shown.seen).toEqual(['Did you play these teams again?', 'Match sent']);
	});

	it('stays until the ending after "Yes, send the match"', async () => {
		await openRecord({ draft: fullDraft(), answers: [recorded()] });
		kit.strict = true;
		await button('Check the match').click();
		await expect.element(h1('Send this match?')).toBeVisible();
		const shown = titles();
		await button('Yes, send the match').click();
		await expect.element(h1('Match sent')).toBeVisible();
		shown.stop();
		expect(shown.seen).toEqual(['Send this match?', 'Match sent']);
	});
});
