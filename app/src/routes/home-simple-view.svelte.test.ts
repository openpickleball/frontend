/**
 * Home (`/`) is Simple Home while Simple view is showing, and the standard Home otherwise
 * (frontend#759). `home-simple-view-not-offered.svelte.test.ts` covers a build that does not
 * offer it. The code read fails here, so each Home shows its own error and reads nothing.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import { myCode } from '#lib/features/players/index.js';
import { simpleView } from '#lib/features/simple-view/index.js';

vi.mock('#lib/features/simple-view/flag.js', () => ({
	SIMPLE_VIEW_RELEASED: false,
	simpleViewOffered: true
}));
vi.mock('$app/navigation', () => ({ goto: vi.fn(async () => {}), snapshot: vi.fn() }));

const { default: Home } = await import('./+page.svelte');

const SIMPLE =
	"We can't reach the server, so we can't load your Home. Check your connection and try again.";
const STANDARD =
	"We can't reach the server, so we can't load your profile. Check your connection and try again.";

function failed() {
	myCode.status = 'error';
	myCode.errorKind = 'network';
}

afterEach(async () => {
	// Unmount first: a mounted gate reads the code again when the store resets.
	await cleanup();
	simpleView.chosen = false;
	myCode.reset();
});

describe('Home and Simple view', () => {
	it('is Simple Home while Simple view is on', async () => {
		failed();
		simpleView.chosen = true;
		await render(Home);
		await expect.element(page.getByText(SIMPLE, { exact: true })).toBeVisible();
		expect(page.getByText(STANDARD, { exact: true }).elements()).toHaveLength(0);
	});

	it('is the standard Home while Simple view is off', async () => {
		failed();
		await render(Home);
		await expect.element(page.getByText(STANDARD, { exact: true })).toBeVisible();
		expect(page.getByText(SIMPLE, { exact: true }).elements()).toHaveLength(0);
	});
});
