/** "Did you play these teams again?" in Simple view (frontend#761, #783). */
import '../../../routes/layout.css'; // eslint-disable-line boundaries/dependencies -- the layout checks need the app styles
import { afterEach, describe, expect, it, vi } from 'vitest';
import { page } from 'vitest/browser';
import { buildCode, type Match, type MatchCode } from '#lib/domain/index.js';
import { session } from '#lib/features/auth/index.js';
import type { SubmitAnswer } from '#lib/features/record-match/index.js';
import { ANSWERS_NOTE } from '#lib/features/same-teams/index.js';
import { fakePage } from './simple-record-history.svelte.js';
import {
	ME,
	button,
	fullDraft,
	h1,
	nameOf,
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
const OTHER = buildCode('match', 'MAT5555DDDD') as MatchCode;
const earlier = (code: MatchCode = EARLIER): Match => ({
	...playedWith('oren', 'bea', 'kit'),
	code
});

async function toQuestion(...answers: SubmitAnswer[]) {
	const opened = await openRecord({ draft: fullDraft(), answers });
	await button('Check the match').click();
	await button('Yes, send the match').click();
	await expect.element(h1('Did you play these teams again?')).toBeVisible();
	return opened;
}

describe('the same teams again', () => {
	it('asks with the earlier match in words, Yes above No', async () => {
		const { onrecorded } = await toQuestion({ ask: [earlier()] });
		expect(fakePage.state.simpleRecord).toEqual({ step: 'same' });
		await expect
			.element(page.getByText('OPEN already has a match between these teams on this day:'))
			.toBeVisible();
		await expect
			.element(
				page.getByText(`You and ${nameOf('oren')} against ${nameOf('bea')} and ${nameOf('kit')}`)
			)
			.toBeVisible();
		await expect.element(page.getByText('Score: 11-7')).toBeVisible();
		await expect.element(page.getByText('Waiting for confirmation')).toBeVisible();
		await expect.element(page.getByText(ANSWERS_NOTE)).toBeVisible();
		const yes = button('Yes, we played again').element().getBoundingClientRect();
		const no = button("No, it's the same match").element().getBoundingClientRect();
		expect(yes.bottom).toBeLessThanOrEqual(no.top);
		expect(onrecorded).not.toHaveBeenCalled();
	});

	it('Yes sends it again naming the earlier match, and ends on Match sent', async () => {
		const { submit, onrecorded } = await toQuestion({ ask: [earlier()] }, recorded());
		await button('Yes, we played again').click();
		await expect.element(h1('Match sent')).toBeVisible();
		expect(submit.mock.calls.map((call) => call[2]?.separateFrom)).toEqual([[], [EARLIER]]);
		expect(onrecorded).toHaveBeenCalledOnce();
	});

	it('asks again with the new list, focus on the question', async () => {
		await toQuestion({ ask: [earlier()] }, { ask: [earlier(OTHER), earlier()] });
		await button('Yes, we played again').click();
		await expect
			.element(page.getByText('OPEN already has 2 matches between these teams on this day:'))
			.toBeVisible();
		await expect.element(h1('Did you play these teams again?')).toHaveFocus();
	});

	it('No sends nothing, drops the draft and opens the match already there', async () => {
		const { submit, onsame, drafts } = await toQuestion({ ask: [earlier()] });
		await button("No, it's the same match").click();
		expect(onsame).toHaveBeenCalledWith(EARLIER);
		expect(submit).toHaveBeenCalledOnce();
		await vi.waitFor(() => expect(drafts.store.read(ME)).toBeNull());
	});
});
