/**
 * Get help's Copy (frontend#763): the label says when it worked, an error under the buttons says
 * when it did not, and one status region that is always in the page reads the result out. The
 * real clipboard is used only in the end-to-end test, so these use stand-ins.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import { HELP_EMAIL } from '#lib/ui/help.js';
import SimpleHelp from './simple-help.svelte';

vi.mock('./flag.js', () => ({ SIMPLE_VIEW_RELEASED: false, simpleViewOffered: true }));
vi.mock('$app/navigation', () => ({ goto: vi.fn(async () => {}) }));

const FAILED = "We couldn't copy the address. Write it down instead.";

afterEach(() => {
	vi.restoreAllMocks();
});

const copyButton = () => page.getByRole('button', { name: 'Copy the email address', exact: true });
const copiedButton = () => page.getByRole('button', { name: 'Email address copied', exact: true });
const status = () => document.querySelectorAll('[role="status"]');

describe('Copy the email address', () => {
	it('has one empty status region before the first press', async () => {
		await render(SimpleHelp, { copyText: async () => {} });
		await expect.element(copyButton()).toBeVisible();
		expect(status()).toHaveLength(1);
		expect(status()[0].textContent?.trim()).toBe('');
	});

	it('copies the address, says so on the button and in the status region, and keeps focus', async () => {
		const copyText = vi.fn(async () => {});
		await render(SimpleHelp, { copyText });
		await copyButton().click();
		await expect.element(copiedButton()).toBeVisible();
		expect(copyText).toHaveBeenCalledExactlyOnceWith(HELP_EMAIL);
		expect(copiedButton().element().querySelector('svg.lucide-check')).not.toBeNull();
		expect(document.activeElement).toBe(copiedButton().element());
		expect(status()).toHaveLength(1);
		const region = status()[0];
		expect(region.textContent?.trim()).toBe('Email address copied.');
		expect(region.querySelector('.sr-only')).not.toBeNull();
		expect(page.getByText(FAILED).query()).toBeNull();
	});

	it('shows the error under the buttons when the clipboard refuses, and keeps the label', async () => {
		await render(SimpleHelp, { copyText: async () => Promise.reject(new Error('Denied')) });
		await copyButton().click();
		await expect.element(page.getByText(FAILED, { exact: true })).toBeVisible();
		await expect.element(copyButton()).toBeVisible();
		expect(document.activeElement).toBe(copyButton().element());
		expect(status()).toHaveLength(1);
		expect(status()[0].textContent?.trim()).toBe(FAILED);
		const error = page.getByText(FAILED, { exact: true }).element();
		expect(
			copyButton().element().compareDocumentPosition(error) & Node.DOCUMENT_POSITION_FOLLOWING
		).toBeTruthy();
	});

	it('counts a browser with no clipboard as a failure', async () => {
		// An own property hides the prototype's getter. Deleting it puts the real one back.
		Object.defineProperty(navigator, 'clipboard', { configurable: true, get: () => undefined });
		try {
			await render(SimpleHelp);
			await copyButton().click();
			await expect.element(page.getByText(FAILED, { exact: true })).toBeVisible();
		} finally {
			delete (navigator as { clipboard?: unknown }).clipboard;
		}
	});

	it('tries again on a second press, and a success removes the error', async () => {
		const copyText = vi
			.fn<(text: string) => Promise<void>>()
			.mockRejectedValueOnce(new Error('Denied'))
			.mockResolvedValueOnce(undefined);
		await render(SimpleHelp, { copyText });
		await copyButton().click();
		await expect.element(page.getByText(FAILED, { exact: true })).toBeVisible();
		await copyButton().click();
		await expect.element(copiedButton()).toBeVisible();
		expect(page.getByText(FAILED).query()).toBeNull();
		expect(copyText).toHaveBeenCalledTimes(2);
	});

	it('puts the label back when a later press fails after a success', async () => {
		const copyText = vi
			.fn<(text: string) => Promise<void>>()
			.mockResolvedValueOnce(undefined)
			.mockRejectedValueOnce(new Error('Denied'));
		await render(SimpleHelp, { copyText });
		await copyButton().click();
		await expect.element(copiedButton()).toBeVisible();
		await copiedButton().click();
		await expect.element(page.getByText(FAILED, { exact: true })).toBeVisible();
		await expect.element(copyButton()).toBeVisible();
		expect(status()[0].textContent?.trim()).toBe(FAILED);
	});
});
