import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { toAppError } from '#lib/api/index.js';
import { session } from '#lib/features/auth/index.js';
import YourData from './your-data.svelte';

// A 404 on a request means the account was deleted while it ran. The backend deletes the export
// with the account, so the email an earlier request promised is not coming either.
beforeEach(() => {
	session.apply({ status: 'signed_in', email: 'player@example.com' });
});

afterEach(() => {
	session.reset();
});

describe('YourData after a 202, then a 404', () => {
	it('shows the 404 message and no Request sent', async () => {
		const requestDataExport = vi
			.fn<() => Promise<string>>()
			.mockResolvedValueOnce('2026-01-02T03:04:05Z')
			.mockRejectedValueOnce(
				toAppError(
					{ code: 'not_found', message: 'x', errors: [] },
					new Response(null, { status: 404 })
				)
			);
		const screen = await render(YourData, { deps: { requestDataExport } });
		const ask = screen.getByRole('button', { name: 'Email me a download link' });
		await ask.click();
		await expect.element(screen.getByText('Request sent')).toBeVisible();

		await ask.click();
		await expect
			.element(screen.getByRole('alert'))
			.toHaveTextContent("We couldn't find your account. Sign in again and try again.");
		await expect.element(screen.getByText('Request sent')).not.toBeInTheDocument();
	});
});
