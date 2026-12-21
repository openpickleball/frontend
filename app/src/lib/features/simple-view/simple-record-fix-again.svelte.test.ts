/** A second refused match to fix, after an ending in the same visit (frontend#761). */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { page } from 'vitest/browser';
import { session } from '#lib/features/auth/index.js';
import { fakeGoto } from './simple-record-history.svelte.js';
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

describe('fixing another refused match after an ending', () => {
	it("opens that match's values and errors", async () => {
		const first = { id: 'refused-1', form: fullDraft(), fields: {} };
		const opened = await openRecord({
			fixing: first,
			path: '/record?fix=refused-1',
			answers: [recorded()]
		});
		await button('Check the match').click();
		await button('Yes, send the match').click();
		await expect.element(h1('Match sent')).toBeVisible();

		// The queue notice's "Fix and record again" for another match: the same route, no remount.
		await fakeGoto('/record?fix=refused-2');
		await opened.screen.rerender({
			fixing: {
				id: 'refused-2',
				form: fullDraft({ games: [{ a: '11', b: '3' }] }),
				fields: { 'games.0': ['Made-up refusal of this game.'] }
			}
		});
		await expect.element(h1('Record a match')).toBeVisible();
		await expect.element(page.getByText('Made-up refusal of this game.')).toBeVisible();
		expect((document.getElementById('game-0-a') as HTMLInputElement).value).toBe('11');
		expect((document.getElementById('game-0-b') as HTMLInputElement).value).toBe('3');
	});
});
