/** A form whose match was recorded or queued sends nothing more (frontend#761). */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AppError } from '#lib/api/index.js';
import { buildCode, type Match, type MatchCode } from '#lib/domain/index.js';
import { session } from '#lib/features/auth/index.js';
import type { QueueFn, SubmitAnswer } from '#lib/features/record-match/index.js';
import { back, fakeNavigating, gotos } from './simple-record-history.svelte.js';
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
const offline = () =>
	new AppError({ kind: 'network', status: null, code: 'network', message: 'Offline.', fields: {} });

/** Yes pressed, a navigation under way to `to`, and the answer held until the test lets it go. */
async function sendWhileNavigating(to: string, options: Parameters<typeof openRecord>[0] = {}) {
	const opened = await openRecord({ draft: fullDraft(), ...options });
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
	fakeNavigating.to = { url: new URL(to, 'http://localhost') };
	return { ...opened, land, fail };
}

/** A press as a tap makes it, which an `aria-disabled` button still gets. */
const tap = (name: string) => (button(name).element() as HTMLElement).click();

describe('a spent form', () => {
	it('sends a recorded match only once, and its Yes looks busy', async () => {
		const opened = await sendWhileNavigating('/');
		opened.land(recorded());
		await vi.waitFor(() => expect(opened.onrecorded).toHaveBeenCalledOnce());
		await expect.element(h1('Send this match?')).toBeVisible();
		tap('Yes, send the match');
		await new Promise((done) => setTimeout(done, 50));
		expect(opened.submit).toHaveBeenCalledOnce();
		await expect.element(button('Yes, send the match')).toHaveAttribute('aria-disabled', 'true');
	});

	it('keeps a queued match on the device only once', async () => {
		const queue = vi.fn<QueueFn>(async () => {});
		const opened = await sendWhileNavigating('/', { queue });
		opened.submit.mockRejectedValue(offline());
		opened.fail(offline());
		await vi.waitFor(() => expect(opened.onqueued).toHaveBeenCalledOnce());
		tap('Yes, send the match');
		await new Promise((done) => setTimeout(done, 50));
		expect(queue).toHaveBeenCalledOnce();
	});
});

describe('a navigation to another fix', () => {
	it('counts as leaving, so a landed send makes no goto', async () => {
		const opened = await sendWhileNavigating('/record?fix=refused-9');
		const before = gotos.length;
		opened.land(recorded());
		await vi.waitFor(() => expect(opened.onrecorded).toHaveBeenCalledOnce());
		await new Promise((done) => setTimeout(done, 50));
		expect(gotos.slice(before)).toEqual([]);
	});
});

describe('No, then staying', () => {
	it('lets the form send again once the player is back on it', async () => {
		const opened = await openRecord({
			draft: fullDraft(),
			answers: [{ ask: [earlier()] }, recorded()]
		});
		await button('Check the match').click();
		await button('Yes, send the match').click();
		await expect.element(h1('Did you play these teams again?')).toBeVisible();
		// The goto to the match never lands: the phone's Back stopped it.
		opened.onsame.mockReturnValueOnce(Promise.resolve());
		await button("No, it's the same match").click();
		back();
		await expect.element(h1('Record a match')).toBeVisible();
		await button('Check the match').click();
		await expect.element(h1('Send this match?')).toBeVisible();
		expect(button('Yes, send the match').element().getAttribute('aria-disabled')).toBeNull();
		await button('Yes, send the match').click();
		await expect.element(h1('Match sent')).toBeVisible();
		expect(opened.submit).toHaveBeenCalledTimes(2);
	});
});
