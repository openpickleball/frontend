/**
 * Use the standard view on Simple Home must not mount the standard Home on / while the app goes
 * to Settings (frontend#759): its reads would start and be thrown away. The navigation here never
 * ends, so the page stays on / as it does mid-navigation. Nor may Simple Home leave a scroll
 * position in the history entry that the standard Home would scroll to on Back. Made-up data only.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import { goto, snapshot } from '$app/navigation';
import { myCode } from '#lib/features/players/index.js';
import { simpleView } from '#lib/features/simple-view/index.js';

vi.mock('#lib/features/simple-view/flag.js', () => ({
	SIMPLE_VIEW_RELEASED: false,
	simpleViewOffered: true
}));
vi.mock('$app/navigation', () => ({ goto: vi.fn(() => new Promise(() => {})), snapshot: vi.fn() }));
vi.mock('$app/state', () => ({ page: { url: new URL('http://localhost/') } }));

const { default: Home } = await import('./+page.svelte');

const SIMPLE =
	"We can't reach the server, so we can't load your Home. Check your connection and try again.";
const STANDARD =
	"We can't reach the server, so we can't load your profile. Check your connection and try again.";

afterEach(async () => {
	// Unmount first: a mounted gate reads the code again when the store resets.
	await cleanup();
	simpleView.chosen = false;
	simpleView.offNote = false;
	localStorage.removeItem('simple-view');
	myCode.reset();
});

describe('Use the standard view on Simple Home', () => {
	it('keeps Simple Home on / until the app has left it', async () => {
		myCode.status = 'error';
		myCode.errorKind = 'network';
		simpleView.chosen = true;
		await render(Home);
		await expect.element(page.getByText(SIMPLE, { exact: true })).toBeVisible();
		await page.getByRole('button', { name: 'Use the standard view', exact: true }).click();
		expect(goto).toHaveBeenCalledExactlyOnceWith('/settings');
		await new Promise((resolve) => requestAnimationFrame(resolve));
		expect(page.getByText(STANDARD, { exact: true }).elements()).toHaveLength(0);
		await expect.element(page.getByText(SIMPLE, { exact: true })).toBeVisible();
	});

	it('leaves no scroll position for the standard Home to restore', async () => {
		myCode.status = 'error';
		myCode.errorKind = 'network';
		simpleView.chosen = true;
		await render(Home);
		await expect.element(page.getByText(SIMPLE, { exact: true })).toBeVisible();
		const options = vi.mocked(snapshot).mock.lastCall?.[0];
		expect(options?.id).toBe('home');
		expect(options?.capture()).toBeNull();
	});
});
