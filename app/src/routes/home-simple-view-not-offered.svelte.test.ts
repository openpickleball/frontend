/**
 * Where Simple view is not offered (the flag module is mocked off here; every build offers it since
 * frontend#764), Home is the standard Home even with Simple view chosen on the device (frontend#759).
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import { myCode } from '#lib/features/players/index.js';

// The choice is read when its module loads, so the device holds it before anything imports it.
vi.hoisted(() => localStorage.setItem('simple-view', 'on'));

vi.mock('#lib/features/simple-view/flag.js', () => ({
	SIMPLE_VIEW_RELEASED: false,
	simpleViewOffered: false
}));
vi.mock('$app/navigation', () => ({ goto: vi.fn(async () => {}), snapshot: vi.fn() }));

const { default: Home } = await import('./+page.svelte');

afterEach(() => {
	localStorage.removeItem('simple-view');
	myCode.reset();
});

describe('Home where Simple view is not offered', () => {
	it('is the standard Home', async () => {
		myCode.status = 'error';
		myCode.errorKind = 'network';
		await render(Home);
		await expect
			.element(
				page.getByText(
					"We can't reach the server, so we can't load your profile. Check your connection and try again.",
					{ exact: true }
				)
			)
			.toBeVisible();
		expect(page.getByText(/load your Home/).elements()).toHaveLength(0);
	});
});
