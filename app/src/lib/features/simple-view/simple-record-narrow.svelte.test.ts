/** Simple view's record form at 320px with 200% text (frontend#761): nothing runs off the side. */
import '../../../routes/layout.css'; // eslint-disable-line boundaries/dependencies -- the sizes need the app styles
import { afterEach, describe, expect, it, vi } from 'vitest';
import { page } from 'vitest/browser';
import { session } from '#lib/features/auth/index.js';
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

afterEach(() => {
	document.documentElement.style.fontSize = '';
});

/** True when no element is wider than the page. */
const fits = () => document.documentElement.scrollWidth <= document.documentElement.clientWidth;

describe('at 320px with 200% text', () => {
	it.each(['form', 'rules', 'ask'] as const)('the %s step fits', async (step) => {
		await page.viewport(320, 640);
		document.documentElement.style.fontSize = '200%';
		await openRecord({
			draft: fullDraft(),
			recent: async () => [playedWith('oren', 'bea', 'kit')]
		});
		if (step === 'rules') await button('Other rules').click();
		if (step === 'ask') await button('Check the match').click();
		await expect.element(page.getByRole('heading', { level: 1 })).toBeVisible();
		void h1;
		expect(fits()).toBe(true);
	});
});
