/**
 * Found in the review round 1 live drive: a hold that starts while a navigation is still running
 * moved focus to the notice heading, then the router blurred it and reset focus to the page body.
 * The notice waits for the navigation to finish before it takes focus.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { flushSync } from 'svelte';
import { render } from 'vitest-browser-svelte';
import { AgreementsStore } from '../agreements.svelte.js';
import AgreementsNotice from './agreements-notice.svelte';

const nav = vi.hoisted(() => ({
	navigating: { to: null as { url: URL } | null },
	after: [] as (() => void)[]
}));

vi.mock('$app/state', () => ({ navigating: nav.navigating }));
vi.mock('$app/navigation', () => ({
	goto: vi.fn(async () => {}),
	afterNavigate: (callback: () => void) => {
		nav.after.push(callback);
	}
}));
vi.mock('../services.js', () => ({ logout: vi.fn(), signOutWarning: vi.fn(() => null) }));

afterEach(() => {
	nav.navigating.to = null;
	nav.after.length = 0;
});

describe('AgreementsNotice focus during a navigation', () => {
	it('takes focus once the navigation has finished', async () => {
		const store = new AgreementsStore();
		const screen = await render(AgreementsNotice, { store, focusOnHold: true });
		// A navigation is running when the hold starts.
		nav.navigating.to = { url: new URL('http://localhost/matches') };
		store.status = 'held';
		store.pending = ['privacy_policy'];
		flushSync();
		await new Promise((resolve) => setTimeout(resolve, 20));
		// The router blurs what has focus and resets focus to the body, then finishes.
		(document.activeElement as HTMLElement | null)?.blur();
		nav.navigating.to = null;
		for (const callback of nav.after) callback();
		await new Promise((resolve) => setTimeout(resolve, 20));
		const heading = screen.getByRole('heading', { name: 'We updated our Privacy Policy' });
		await expect.element(heading).toHaveFocus();
	});
});
