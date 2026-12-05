/**
 * Review round 2, B5: after the notice took focus, a tap or a click on plain text left focus on the
 * page body (as WebKit does), and the notice pulled focus, and the scroll, back to itself. A
 * pointer or a key since the notice took focus means the player moved on: focus stays put.
 */
import { describe, expect, it, vi } from 'vitest';
import { flushSync } from 'svelte';
import { render } from 'vitest-browser-svelte';
import { AgreementsStore } from '../agreements.svelte.js';
import AgreementsNotice from './agreements-notice.svelte';

vi.mock('$app/navigation', () => ({ goto: vi.fn(async () => {}) }));
vi.mock('../services.js', () => ({ logout: vi.fn(), signOutWarning: vi.fn(() => null) }));

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

describe('AgreementsNotice after the player taps elsewhere', () => {
	for (const event of ['pointerdown', 'keydown'] as const) {
		it(`leaves focus alone after a ${event}`, async () => {
			const store = new AgreementsStore();
			const screen = await render(AgreementsNotice, { store, focusOnHold: true });
			store.status = 'held';
			store.pending = ['privacy_policy'];
			flushSync();
			const heading = screen.getByRole('heading', { name: 'We updated our Privacy Policy' });
			await expect.element(heading).toHaveFocus();

			document.body.dispatchEvent(new Event(event, { bubbles: true }));
			(document.activeElement as HTMLElement | null)?.blur();
			await wait(50);
			expect(document.activeElement).toBe(document.body);
		});
	}
});
