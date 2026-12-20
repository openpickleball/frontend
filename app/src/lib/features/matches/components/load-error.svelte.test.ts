import { describe, expect, it, onTestFinished, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import LoadError from './load-error.svelte';

describe('LoadError', () => {
	it('tells an offline player to check the connection, as a polite status', async () => {
		await render(LoadError, { kind: 'network', onretry: vi.fn() });
		const status = page.getByRole('status');
		await expect.element(status.getByText("You're offline.")).toBeVisible();
		await expect.element(status.getByText(/Check it, then try again/)).toBeVisible();
		await expect.element(status.getByRole('button', { name: 'Try again' })).toBeVisible();
		await expect.element(page.getByRole('alert')).not.toBeInTheDocument();
	});

	it('asks a throttled player to wait, as an alert', async () => {
		await render(LoadError, { kind: 'throttled', onretry: vi.fn() });
		const alert = page.getByRole('alert');
		await expect.element(alert.getByText("Your matches didn't load.")).toBeVisible();
		await expect.element(alert.getByText(/Too many requests/)).toBeVisible();
		await expect.element(alert.getByRole('button', { name: 'Try again' })).toBeVisible();
	});

	it('links a signed-out player to sign in, with no "Try again"', async () => {
		await render(LoadError, { kind: 'unauthenticated', onretry: vi.fn() });
		const alert = page.getByRole('alert');
		await expect.element(alert.getByText("You're not signed in.")).toBeVisible();
		await expect
			.element(alert.getByRole('link', { name: 'Sign in' }))
			.toHaveAttribute('href', '/account/login');
		await expect.element(page.getByRole('button', { name: 'Try again' })).not.toBeInTheDocument();
	});

	it.each(['server', null] as const)(
		'says something went wrong on our side for kind %s, as an alert',
		async (kind) => {
			await render(LoadError, { kind, onretry: vi.fn() });
			const alert = page.getByRole('alert');
			await expect.element(alert.getByText("Your matches didn't load.")).toBeVisible();
			await expect.element(alert.getByText(/Something went wrong on our side/)).toBeVisible();
			await expect.element(alert.getByRole('button', { name: 'Try again' })).toBeVisible();
		}
	);

	it("speaks of these matches, not yours, for another player's", async () => {
		await render(LoadError, { kind: 'server', onretry: vi.fn(), own: false });
		await expect.element(page.getByText("These matches didn't load.")).toBeVisible();
		expect(document.body.textContent).not.toMatch(/your matches/i);
	});

	it.each([
		['network', 'These matches need a connection. Check it, then try again.'],
		['unauthenticated', 'Sign in to see these matches.']
	] as const)('says %s about these matches', async (kind, text) => {
		await render(LoadError, { kind, onretry: vi.fn(), own: false });
		await expect.element(page.getByText(text)).toBeVisible();
	});

	it('names another list in the title and the sentences', async () => {
		await render(LoadError, { kind: 'network', onretry: vi.fn(), list: 'Held matches' });
		await expect
			.element(page.getByText('Held matches need a connection. Check it, then try again.'))
			.toBeVisible();
	});

	it('moves no focus when the retry was dropped', async () => {
		const title = document.body.appendChild(document.createElement('h1'));
		title.tabIndex = -1;
		onTestFinished(() => title.remove());
		const onretry = vi.fn(async () => false);
		await render(LoadError, { kind: 'server', onretry });
		await page.getByRole('button', { name: 'Try again' }).click();
		await vi.waitFor(() => expect(onretry).toHaveBeenCalledOnce());
		expect(document.activeElement).not.toBe(title);
	});

	it('"Try again" retries once', async () => {
		const onretry = vi.fn();
		await render(LoadError, { kind: 'network', onretry });
		await page.getByRole('button', { name: 'Try again' }).click();
		expect(onretry).toHaveBeenCalledOnce();
	});
});
