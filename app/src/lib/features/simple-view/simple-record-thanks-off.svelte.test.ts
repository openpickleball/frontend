/** Until OPEN's pilot opens, the Simple ending says what it always said (frontend#912). */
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

afterEach(() => session.reset());

describe('the end of a sent match before the pilot opens', () => {
	it('has only its title, who checks the score and See the match', async () => {
		const { screen } = await openRecord({ draft: fullDraft(), answers: [recorded()] });
		await button('Check the match').click();
		await button('Yes, send the match').click();
		await expect.element(h1('Match sent')).toHaveFocus();
		expect(h1('Match sent').element().hasAttribute('aria-describedby')).toBe(false);
		expect(screen.container.textContent?.replace(/\s+/g, ' ').trim()).toBe(
			'Match sent The other team will be asked to check the score. See the match'
		);
		await expect.element(page.getByRole('link', { name: 'See the match' })).toBeVisible();
	});
});
