import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { toAppError } from '#lib/api/index.js';
import { session } from '#lib/features/auth/index.js';
import DataExportDownload from './data-export-download.svelte';
import YourData from './your-data.svelte';

// Copy that is true today. The request limit is a few a day (or the account's general limit),
// not "a moment". A request 404 means the account is gone, not a bad link. The download 404 is
// the same for every bad key, including another account's.
const openError = (status: number, code: string) =>
	toAppError({ code, message: 'x', errors: [] }, new Response(null, { status }));

beforeEach(() => {
	session.apply({ status: 'signed_in', email: 'player@example.com' });
});

afterEach(() => {
	session.reset();
});

describe('YourData messages for this request', () => {
	it.each([
		[429, 'throttled', "You've asked for a copy too many times. Try again later."],
		[404, 'not_found', "We couldn't find your account. Sign in again and try again."]
	])('a %i says what it means here', async (status, code, message) => {
		const requestDataExport = vi.fn(async (): Promise<string> => {
			throw openError(status, code);
		});
		const screen = await render(YourData, { deps: { requestDataExport } });
		await screen.getByRole('button', { name: 'Email me a download link' }).click();
		await expect.element(screen.getByRole('alert')).toHaveTextContent(message);
	});
});

describe('DataExportDownload 404', () => {
	it('also says to sign in with the account that asked', async () => {
		const screen = await render(DataExportDownload, {
			key: 'other',
			deps: {
				downloadDataExport: vi.fn(async (): Promise<string> => {
					throw openError(404, 'not_found');
				}),
				saveDataExport: vi.fn()
			}
		});
		await screen.getByRole('button', { name: 'Download your data' }).click();
		await expect
			.element(
				screen.getByText(
					"It may have expired or been used already. Make sure you're signed in with the account that asked for it. You can ask for a new one on Copy of your data."
				)
			)
			.toBeVisible();
	});
});
