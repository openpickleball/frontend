import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { session } from '#lib/features/auth/index.js';
import YourData from './your-data.svelte';

// A second request replaces the first export, so the first email's link stops working. The
// player needs to see that the second request went: the notice comes back as a new element.
beforeEach(() => {
	session.apply({ status: 'signed_in', email: 'player@example.com' });
});

afterEach(() => {
	session.reset();
});

describe('YourData: two requests sent', () => {
	it('renders a new Request sent notice for the second 202', async () => {
		const requestDataExport = vi.fn(async () => '2026-01-02T03:04:05Z');
		const screen = await render(YourData, { deps: { requestDataExport } });
		const ask = screen.getByRole('button', { name: 'Email me a download link' });
		await ask.click();
		await expect.element(screen.getByRole('status')).toBeVisible();
		const first = screen.getByRole('status').element();

		await ask.click();
		await vi.waitFor(() => expect(requestDataExport).toHaveBeenCalledTimes(2));
		await expect.element(ask).toHaveAttribute('aria-busy', 'false');
		await vi.waitFor(() => expect(screen.getByRole('status').element()).not.toBe(first));
		expect(first.isConnected).toBe(false);
		await expect.element(screen.getByRole('status')).toMatchTextContent(/Request sent/);
	});
});
