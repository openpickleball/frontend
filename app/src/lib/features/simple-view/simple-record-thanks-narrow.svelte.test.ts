/** The Simple ending with the thanks at 320px with 200% text (frontend#912): nothing runs off the side. */
import '../../../routes/layout.css'; // eslint-disable-line boundaries/dependencies -- the sizes need the app styles
import { afterEach, describe, expect, it, vi } from 'vitest';
import { page } from 'vitest/browser';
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

afterEach(() => {
	session.reset();
	document.documentElement.style.fontSize = '';
});

describe('the end of a sent match at 320px with 200% text', () => {
	it('fits, and keeps the thanks on the page', async () => {
		await page.viewport(320, 568);
		document.documentElement.style.fontSize = '200%';
		await openRecord({ draft: fullDraft(), answers: [recorded()] });
		await button('Check the match').click();
		await button('Yes, send the match').click();
		await expect.element(h1('Match sent')).toBeVisible();
		const root = document.documentElement;
		expect(root.scrollWidth).toBeLessThanOrEqual(root.clientWidth);
		const line = page.getByText('Thanks for helping build OPEN.').element().getBoundingClientRect();
		expect(line.left).toBeGreaterThanOrEqual(0);
		expect(line.right).toBeLessThanOrEqual(320);
	});

	it('fits with the longest line about matches contributed after the thanks', async () => {
		await page.viewport(320, 568);
		document.documentElement.style.fontSize = '200%';
		const contribution =
			"Not counting this one, you've played in 1,234 of the 1,234,560+ matches improving OPEN.";
		await openRecord({ draft: fullDraft(), answers: [recorded()], contribution });
		await button('Check the match').click();
		await button('Yes, send the match').click();
		await expect.element(h1('Match sent')).toBeVisible();
		const text = page.getByText(`Thanks for helping build OPEN. ${contribution}`, { exact: true });
		await expect.element(text).toBeVisible();
		const root = document.documentElement;
		expect(root.scrollWidth).toBeLessThanOrEqual(root.clientWidth);
		const box = text.element().getBoundingClientRect();
		expect(box.left).toBeGreaterThanOrEqual(0);
		expect(box.right).toBeLessThanOrEqual(320);
	});
});
