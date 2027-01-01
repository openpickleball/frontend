/**
 * Simple Home's code loads only for a player in Simple view (frontend#993). When it can't load, the
 * page says so and tries again. Made-up data only.
 */
import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import { myCode } from '#lib/features/players/index.js';
import { loadSimpleHome, simpleView } from '#lib/features/simple-view/index.js';

vi.mock('$app/navigation', () => ({ goto: vi.fn(async () => {}), snapshot: vi.fn() }));
vi.mock('#lib/features/simple-view/index.js', async (importOriginal) => {
	const real = await importOriginal<typeof import('#lib/features/simple-view/index.js')>();
	return { ...real, loadSimpleHome: vi.fn(real.loadSimpleHome) };
});

const { default: Home } = await import('./+page.svelte');

const greeting = page.getByRole('heading', { level: 1, name: /^Hello/ });

afterEach(async () => {
	await cleanup();
	simpleView.chosen = false;
	myCode.reset();
	vi.mocked(loadSimpleHome).mockClear();
});

it('says that it did not load, and tries again', async () => {
	myCode.status = 'error';
	myCode.errorKind = 'network';
	simpleView.chosen = true;
	vi.mocked(loadSimpleHome).mockRejectedValueOnce(new TypeError('Failed to fetch'));
	await render(Home);
	await expect.element(page.getByText("Your Home didn't load.", { exact: true })).toBeVisible();
	await page.getByRole('button', { name: 'Try again' }).click();
	await expect.element(greeting).toBeVisible();
	expect(page.getByText("Your Home didn't load.").elements()).toHaveLength(0);
});

it('is not loaded for the standard Home', async () => {
	myCode.status = 'error';
	await render(Home);
	await expect.element(page.getByText(/load your profile/)).toBeVisible();
	expect(loadSimpleHome).not.toHaveBeenCalled();
});
