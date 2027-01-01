/**
 * Simple Home's code loads only for a player in Simple view (frontend#993). When it can't load, the
 * page says so as Simple Home's own error does, with Try again and the way to the standard view.
 * Made-up data only.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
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
const real = await loadSimpleHome();

const MESSAGE = "We can't load your Home right now. Check your connection and try again.";
const message = page.getByRole('alert').getByText(MESSAGE, { exact: true });
const tryAgain = page.getByRole('button', { name: 'Try again', exact: true });
const title = page.getByRole('heading', { level: 1 });

beforeEach(() => {
	// The code read fails, so Simple Home reads nothing more once it is here.
	myCode.status = 'error';
	myCode.errorKind = 'server';
	vi.mocked(loadSimpleHome).mockReset().mockResolvedValue(real);
	// With a connection, a second failure reloads the page (`Late`), and this one is the test's.
	vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
});
afterEach(async () => {
	await cleanup();
	simpleView.chosen = false;
	myCode.reset();
	vi.restoreAllMocks();
});

const failOnce = () =>
	vi.mocked(loadSimpleHome).mockRejectedValueOnce(new TypeError('Failed to fetch'));

describe("Simple Home whose code didn't load", () => {
	beforeEach(async () => {
		simpleView.chosen = true;
		failOnce();
		await render(Home);
		await expect.element(message).toBeVisible();
	});

	it('has the large parts of Simple view, one filled button and the way to the standard view', async () => {
		const standard = page.getByRole('button', { name: 'Use the standard view', exact: true });
		for (const button of [tryAgain, standard]) await expect.element(button).toHaveClass('min-h-16');
		await expect.element(tryAgain).toHaveClass('bg-secondary');
		await expect.element(standard).not.toHaveClass('bg-secondary');
		await expect.element(title).toHaveTextContent('Hello');
		expect(title.elements()).toHaveLength(1);
	});

	it('keeps the message and a busy button while it tries again, and focus when it fails again', async () => {
		const answer = Promise.withResolvers<typeof real>();
		vi.mocked(loadSimpleHome).mockReturnValueOnce(answer.promise);
		await tryAgain.click();
		await expect.element(tryAgain).toHaveAttribute('aria-busy', 'true');
		await expect.element(tryAgain).toHaveAttribute('aria-disabled', 'true');
		await expect.element(message).toBeVisible();
		await expect.element(tryAgain).toHaveFocus();
		(tryAgain.element() as HTMLElement).click();
		expect(loadSimpleHome).toHaveBeenCalledTimes(2);
		answer.reject(new TypeError('Failed to fetch'));
		await expect.element(tryAgain).toHaveAttribute('aria-busy', 'false');
		await expect.element(message).toBeVisible();
		await expect.element(tryAgain).toHaveFocus();
	});

	it('gives focus to the title of Simple Home once it is here', async () => {
		await tryAgain.click();
		await expect.element(page.getByText(/Something went wrong on our side/)).toBeVisible();
		expect(page.getByText(MESSAGE).elements()).toHaveLength(0);
		await expect.element(title).toHaveFocus();
	});
});

it('is not loaded for the standard Home', async () => {
	await render(Home);
	await expect.element(page.getByText(/load your profile/)).toBeVisible();
	expect(loadSimpleHome).not.toHaveBeenCalled();
});
