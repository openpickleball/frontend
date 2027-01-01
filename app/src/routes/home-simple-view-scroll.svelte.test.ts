/**
 * Simple Home keeps no scroll position of its own and leaves the browser's restore alone
 * (frontend#759): Back, Forward or a reload onto it must not move the page, whatever the history
 * entry holds. Made-up data only.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { flushSync } from 'svelte';
import { cleanup, render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import { snapshot } from '$app/navigation';
import { myCode } from '#lib/features/players/index.js';
import { simpleView } from '#lib/features/simple-view/index.js';

vi.mock('#lib/features/simple-view/flag.js', () => ({
	SIMPLE_VIEW_RELEASED: false,
	simpleViewOffered: true
}));
vi.mock('$app/navigation', () => ({ goto: vi.fn(async () => {}), snapshot: vi.fn() }));

const { default: Home } = await import('./+page.svelte');

afterEach(async () => {
	// Unmount first: a mounted gate reads the code again when the store resets.
	await cleanup();
	simpleView.chosen = false;
	myCode.reset();
	vi.restoreAllMocks();
});

const frame = () => new Promise((resolve) => requestAnimationFrame(resolve));

describe('Simple Home and the scroll position', () => {
	it.each([400, null])(
		'leaves the page where the browser put it for an entry holding %s',
		async (kept) => {
			myCode.status = 'error';
			simpleView.chosen = true;
			const scrollTo = vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
			await render(Home);
			await expect
				.element(page.getByRole('button', { name: 'Try again', exact: true }))
				.toBeVisible();
			const options = vi.mocked(snapshot).mock.lastCall?.[0];
			expect(options?.id).toBe('home');
			options?.restore(kept);
			flushSync();
			await frame();
			expect(scrollTo).not.toHaveBeenCalled();
		}
	);
});
