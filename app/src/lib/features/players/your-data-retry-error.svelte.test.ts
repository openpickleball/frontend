import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { toAppError } from '#lib/api/index.js';
import { session } from '#lib/features/auth/index.js';
import YourData from './your-data.svelte';

// A retry that fails with the same message must still show that it ran: the alert comes back as
// a new element, so it is announced again. (A cancel keeps the same element:
// your-data-alert-stays.svelte.test.ts.)
beforeEach(() => {
	session.apply({ status: 'signed_in', email: 'player@example.com' });
});

afterEach(() => {
	session.reset();
});

describe('YourData: the same error twice', () => {
	it('renders a new alert element for the second failure', async () => {
		const requestDataExport = vi.fn(async (): Promise<string> => {
			throw toAppError(
				{ code: 'error', message: 'x', errors: [] },
				new Response(null, { status: 500 })
			);
		});
		const screen = await render(YourData, { deps: { requestDataExport } });
		const ask = screen.getByRole('button', { name: 'Email me a download link' });
		await ask.click();
		await expect.element(screen.getByRole('alert')).toBeVisible();
		const first = screen.getByRole('alert').element();

		await ask.click();
		await vi.waitFor(() => expect(requestDataExport).toHaveBeenCalledTimes(2));
		await expect.element(ask).toHaveAttribute('aria-busy', 'false');
		await vi.waitFor(() => expect(screen.getByRole('alert').element()).not.toBe(first));
		expect(first.isConnected).toBe(false);
		await expect
			.element(screen.getByRole('alert'))
			.toHaveTextContent('Something went wrong on our side. Wait a moment, then try again.');
	});
});
