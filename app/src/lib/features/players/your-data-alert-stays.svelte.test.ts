import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { toAppError } from '#lib/api/index.js';
import { reauthPrompt, session } from '#lib/features/auth/index.js';
import YourData from './your-data.svelte';

// An error alert that is removed and put back is announced again by screen readers. While a
// second press waits at the prompt, and after it is cancelled, the earlier alert stays put.
const openError = (status: number, code: string) =>
	toAppError({ code, message: 'x', errors: [] }, new Response(null, { status }));

beforeEach(() => {
	session.apply({ status: 'signed_in', email: 'player@example.com' });
});

afterEach(() => {
	reauthPrompt.settle(false);
	session.reset();
});

describe('YourData: an earlier error through a cancelled prompt', () => {
	it('keeps the same alert element in the page the whole time', async () => {
		const requestDataExport = vi
			.fn<() => Promise<string>>()
			.mockRejectedValueOnce(openError(500, 'error'))
			.mockRejectedValueOnce(openError(403, 'reauthentication_required'));
		const screen = await render(YourData, { deps: { requestDataExport } });
		const ask = screen.getByRole('button', { name: 'Email me a download link' });
		await ask.click();
		await expect.element(screen.getByRole('alert')).toBeVisible();
		const alert = screen.getByRole('alert').element();

		await ask.click();
		await vi.waitFor(() => expect(reauthPrompt.request).not.toBeNull());
		expect(alert.isConnected).toBe(true);
		reauthPrompt.settle(false);
		await expect.element(ask).toHaveAttribute('aria-busy', 'false');
		expect(alert.isConnected).toBe(true);
		expect(screen.getByRole('alert').element()).toBe(alert);
	});
});
