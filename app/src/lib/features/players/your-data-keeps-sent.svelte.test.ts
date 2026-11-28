import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { toAppError } from '#lib/api/index.js';
import { reauthPrompt, session } from '#lib/features/auth/index.js';
import YourData from './your-data.svelte';

// A request that was sent stays sent: the email is on its way. A later press that is cancelled
// or refused must not hide that.
const EMAIL = 'player@example.com';
const SENT = `Request sent Check your email at ${EMAIL} for the download link. A new request replaces the earlier one.`;
const ask = { name: 'Email me a download link' };
const openError = (status: number, code: string) =>
	toAppError({ code, message: 'x', errors: [] }, new Response(null, { status }));

beforeEach(() => {
	session.apply({ status: 'signed_in', email: EMAIL });
});

afterEach(() => {
	reauthPrompt.settle(false);
	session.reset();
});

describe('YourData after a request was sent', () => {
	it('keeps the sent notice when the next press is cancelled at the prompt', async () => {
		const requestDataExport = vi
			.fn<() => Promise<string>>()
			.mockResolvedValueOnce('2026-01-02T03:04:05Z')
			.mockRejectedValueOnce(openError(403, 'reauthentication_required'));
		const screen = await render(YourData, { deps: { requestDataExport } });
		await screen.getByRole('button', ask).click();
		await expect.element(screen.getByRole('status')).toHaveTextContent(SENT);

		await screen.getByRole('button', ask).click();
		await vi.waitFor(() => expect(reauthPrompt.request).not.toBeNull());
		reauthPrompt.settle(false);
		await expect.element(screen.getByRole('button', ask)).toHaveAttribute('aria-busy', 'false');
		await expect.element(screen.getByRole('status')).toHaveTextContent(SENT);
		expect(screen.getByRole('alert').elements()).toHaveLength(0);
	});

	it('keeps the sent notice next to the error when the next press is refused', async () => {
		const requestDataExport = vi
			.fn<() => Promise<string>>()
			.mockResolvedValueOnce('2026-01-02T03:04:05Z')
			.mockRejectedValueOnce(openError(500, 'error'));
		const screen = await render(YourData, { deps: { requestDataExport } });
		await screen.getByRole('button', ask).click();
		await expect.element(screen.getByRole('status')).toHaveTextContent(SENT);

		await screen.getByRole('button', ask).click();
		await expect
			.element(screen.getByRole('alert'))
			.toHaveTextContent('Something went wrong on our side. Wait a moment, then try again.');
		await expect.element(screen.getByRole('status')).toHaveTextContent(SENT);
	});
});
