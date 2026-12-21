/**
 * A send's answer is handled for the match it was sent for, not for the address or step showing
 * when it lands (frontend#761). Shallow gotos behave as SvelteKit 3.5's here (`kit.strict`).
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { page } from 'vitest/browser';
import type { Match } from '#lib/domain/index.js';
import { session } from '#lib/features/auth/index.js';
import type { SubmitAnswer } from '#lib/features/record-match/index.js';
import { back, fakeGoto, gotos, kit } from './simple-record-history.svelte.js';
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

const refused = (id: string, games = [{ a: '11', b: '7' }]) => ({
	id,
	form: fullDraft({ games }),
	fields: {}
});

describe('the match a send was for', () => {
	it('tells the page the fix it was for, after another fix took its place', async () => {
		const opened = await openRecord({
			fixing: refused('refused-1'),
			path: '/record?fix=refused-1'
		});
		kit.strict = true;
		let land!: (answer: SubmitAnswer) => void;
		opened.submit.mockImplementationOnce(() => new Promise<SubmitAnswer>((done) => (land = done)));
		await button('Check the match').click();
		await expect.element(h1('Send this match?')).toBeVisible();
		await button('Yes, send the match').click();
		await expect.element(button('Sending…')).toBeVisible();

		// "Fix and record again" for another refused match, on this same page.
		await fakeGoto('/record?fix=refused-2');
		await opened.screen.rerender({ fixing: refused('refused-2', [{ a: '11', b: '2' }]) });
		await expect.element(h1('Record a match')).toBeVisible();
		land(recorded());
		await vi.waitFor(() => expect(opened.onrecorded).toHaveBeenCalledWith(recorded(), 'refused-1'));
		await new Promise((done) => setTimeout(done, 50));
		await expect.element(h1('Record a match')).toBeVisible();
		expect((document.getElementById('game-0-b') as HTMLInputElement).value).toBe('2');
	});

	it('mounts no blank form before the ending of a fix', async () => {
		const recent = vi.fn(async (): Promise<Match[]> => []);
		const opened = await openRecord({
			fixing: refused('refused-1'),
			path: '/record?fix=refused-1',
			answers: [recorded()],
			recent
		});
		kit.strict = true;
		await button('Check the match').click();
		await button('Yes, send the match').click();
		await expect.element(h1('Match sent')).toBeVisible();
		await new Promise((done) => setTimeout(done, 50));
		// Each form reads the recent players when it mounts: only the first one did.
		expect(recent).toHaveBeenCalledOnce();
		expect(opened.onrecorded).toHaveBeenCalledOnce();
	});

	it("writes the steps after an ending without the ended fix's ?fix=", async () => {
		await openRecord({
			fixing: refused('refused-1'),
			path: '/record?fix=refused-1',
			answers: [recorded()]
		});
		kit.strict = true;
		await button('Check the match').click();
		await button('Yes, send the match').click();
		await expect.element(h1('Match sent')).toBeVisible();
		back();
		await expect.element(h1('Record a match')).toBeVisible();
		const before = gotos.length;
		await button('Other rules').click();
		await expect.element(h1('Other rules')).toBeVisible();
		expect(gotos.slice(before).map((one) => one.url)).toEqual(['/record']);
		expect(page.getByText(/fix/).elements()).toHaveLength(0);
	});
});
