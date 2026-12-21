/**
 * Get help's Copy result belongs to the press that made it (frontend#763). A repeated result is
 * new in the page, so a screen reader reads it again, and only the latest press's result shows.
 * Stand-ins only, with deferred promises and no timers.
 */
import { tick } from 'svelte';
import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import SimpleHelp from './simple-help.svelte';

vi.mock('./flag.js', () => ({ SIMPLE_VIEW_RELEASED: false, simpleViewOffered: true }));
vi.mock('$app/navigation', () => ({ goto: vi.fn(async () => {}) }));

const FAILED = "We couldn't copy the address. Write it down instead.";
const COPIED = 'Email address copied.';

const copyButton = () => page.getByRole('button', { name: 'Copy the email address', exact: true });
const copiedButton = () => page.getByRole('button', { name: 'Email address copied', exact: true });
const region = () => document.querySelector('[role="status"]')!;
const shown = (text: string) =>
	[...region().querySelectorAll('*')].find(
		(element) => element.children.length === 0 && element.textContent?.trim() === text
	) ?? null;

function deferred() {
	let resolve!: () => void;
	let reject!: (error: unknown) => void;
	const promise = new Promise<void>((yes, no) => {
		resolve = yes;
		reject = no;
	});
	return { promise, resolve, reject };
}

describe('the result of each Copy press', () => {
	it('puts a new error in the page when a second press fails again', async () => {
		const copyText = vi.fn(async () => Promise.reject(new Error('Denied')));
		await render(SimpleHelp, { copyText });
		await copyButton().click();
		await expect.element(page.getByText(FAILED, { exact: true })).toBeVisible();
		const first = shown(FAILED);
		expect(first).not.toBeNull();
		await copyButton().click();
		await expect.poll(() => copyText.mock.calls.length).toBe(2);
		await expect.poll(() => first!.isConnected).toBe(false);
		expect(shown(FAILED)).not.toBeNull();
		expect(region().contains(shown(FAILED))).toBe(true);
	});

	it('puts new copied text in the status region when a second press works again', async () => {
		const copyText = vi.fn(async () => {});
		await render(SimpleHelp, { copyText });
		await copyButton().click();
		await expect.element(copiedButton()).toBeVisible();
		const first = shown(COPIED);
		expect(first).not.toBeNull();
		await copiedButton().click();
		await expect.poll(() => copyText.mock.calls.length).toBe(2);
		await expect.poll(() => first!.isConnected).toBe(false);
		expect(shown(COPIED)).not.toBeNull();
		expect(document.activeElement).toBe(copiedButton().element());
	});

	it('shows the later press when the earlier one settles last', async () => {
		const earlier = deferred();
		const later = deferred();
		const copyText = vi
			.fn<(text: string) => Promise<void>>()
			.mockReturnValueOnce(earlier.promise)
			.mockReturnValueOnce(later.promise);
		await render(SimpleHelp, { copyText });
		await copyButton().click();
		await copyButton().click();
		expect(copyText).toHaveBeenCalledTimes(2);
		later.resolve();
		await expect.element(copiedButton()).toBeVisible();
		earlier.reject(new Error('Denied'));
		// This handler is added after the page's own, so it runs after the page has seen the
		// failure, and tick() then puts any change in the page.
		await earlier.promise.catch(() => {});
		await tick();
		expect(copiedButton().query()).not.toBeNull();
		expect(page.getByText(FAILED).query()).toBeNull();
		expect(region().textContent?.trim()).toBe(COPIED);
	});
});
