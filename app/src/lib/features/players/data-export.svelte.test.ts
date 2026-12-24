import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { userEvent } from 'vitest/browser';
import { toAppError } from '#lib/api/index.js';
import { reauthPrompt, session } from '#lib/features/auth/index.js';
import DataExportDownload from './data-export-download.svelte';
import { DATA_EXPORT_FILENAME, REVOKE_AFTER_MS, saveDataExport } from './data-export.js';
import YourData from './your-data.svelte';

const EMAIL = 'player@example.com';
const THROTTLED = 'Too many attempts. Wait a moment and try again.';
const NETWORK = "We can't reach the server. Check your connection and try again.";
const SERVER = 'Something went wrong on our side. Wait a moment, then try again.';

const openError = (status: number, code: string) =>
	toAppError({ code, message: 'x', errors: [] }, new Response(null, { status }));

function deferred<T>() {
	let resolve!: (value: T) => void;
	const promise = new Promise<T>((yes) => (resolve = yes));
	return { promise, resolve };
}

beforeEach(() => {
	session.apply({ status: 'signed_in', email: EMAIL });
});

afterEach(() => {
	reauthPrompt.settle(false);
	session.reset();
	vi.restoreAllMocks();
});

describe('YourData (Profile > Copy of your data)', () => {
	const ask = { name: 'Email me a download link' };

	it('explains the emailed link and offers one button, with no email-us text', async () => {
		const screen = await render(YourData, { deps: { requestDataExport: vi.fn() } });
		await expect
			.element(
				screen.getByText(
					'You can always get a copy of your data. We email a download link to the address you sign in with. The link works once and lasts 24 hours.'
				)
			)
			.toBeVisible();
		await expect.element(screen.getByRole('button', ask)).toBeVisible();
		expect(screen.getByRole('button').elements()).toHaveLength(1);
		expect(document.body.textContent).not.toContain('not ready yet');
		expect(document.body.textContent).not.toContain('info@openpb.org');
	});

	it('names no sign-in with the address to a player with no password', async () => {
		session.apply({ status: 'signed_in', email: EMAIL, passwordless: true });
		const screen = await render(YourData, { deps: { requestDataExport: vi.fn() } });
		await expect
			.element(
				screen.getByText(
					"You can always get a copy of your data. We email a download link to your account's address. The link works once and lasts 24 hours."
				)
			)
			.toBeVisible();
	});

	it('sends the request and says to check the signed-in address', async () => {
		const requestDataExport = vi.fn(async () => '2026-01-02T03:04:05Z');
		const screen = await render(YourData, { deps: { requestDataExport } });
		await screen.getByRole('button', ask).click();
		await expect.element(screen.getByRole('status')).toMatchTextContent(/^Request sent/);
		await expect
			.element(screen.getByRole('status'))
			.toHaveTextContent(
				`Request sent Check your email at ${EMAIL} for the download link. A new request replaces the earlier one.`
			);
		expect(requestDataExport).toHaveBeenCalledTimes(1);
		// The button stays, to ask again.
		await expect.element(screen.getByRole('button', ask)).toBeEnabled();
		await screen.getByRole('button', ask).click();
		await vi.waitFor(() => expect(requestDataExport).toHaveBeenCalledTimes(2));
	});

	it('shows a spinner and aria-busy while in flight, and a second press sends nothing', async () => {
		const answer = deferred<string>();
		const requestDataExport = vi.fn(() => answer.promise);
		const screen = await render(YourData, { deps: { requestDataExport } });
		const button = screen.getByRole('button', ask);
		await button.click();
		await expect.element(button).toHaveAttribute('aria-busy', 'true');
		expect(button.element().querySelector('svg')).not.toBeNull();
		(button.element() as HTMLButtonElement).click();
		expect(requestDataExport).toHaveBeenCalledTimes(1);
		answer.resolve('2026-01-02T03:04:05Z');
		await expect.element(button).toHaveAttribute('aria-busy', 'false');
		expect(button.element().querySelector('svg')).toBeNull();
	});

	it('opens the confirm prompt on reauthentication_required, then sends again', async () => {
		const requestDataExport = vi
			.fn<() => Promise<string>>()
			.mockRejectedValueOnce(openError(403, 'reauthentication_required'))
			.mockResolvedValueOnce('2026-01-02T03:04:05Z');
		const screen = await render(YourData, { deps: { requestDataExport } });
		await screen.getByRole('button', ask).click();
		await vi.waitFor(() => expect(reauthPrompt.request).not.toBeNull());
		expect(reauthPrompt.request?.methods).toEqual(['password', 'code']);
		reauthPrompt.settle(true);
		await expect.element(screen.getByRole('status')).toMatchTextContent(/^Request sent/);
		expect(requestDataExport).toHaveBeenCalledTimes(2);
	});

	it('goes back to the start with no error when the prompt is cancelled', async () => {
		const requestDataExport = vi
			.fn<() => Promise<string>>()
			.mockRejectedValue(openError(403, 'reauthentication_required'));
		const screen = await render(YourData, { deps: { requestDataExport } });
		const button = screen.getByRole('button', ask);
		await button.click();
		await vi.waitFor(() => expect(reauthPrompt.request).not.toBeNull());
		reauthPrompt.settle(false);
		await expect.element(button).toHaveAttribute('aria-busy', 'false');
		expect(screen.getByRole('alert').elements()).toHaveLength(0);
		expect(screen.getByRole('status').elements()).toHaveLength(0);
		expect(requestDataExport).toHaveBeenCalledTimes(1);
	});

	it.each([
		// 429 and 404 have their own text here: data-export-copy.svelte.test.ts.
		['an unexpected failure', toAppError(new TypeError('boom')), SERVER],
		['a 500', openError(500, 'error'), SERVER]
	])('shows the message for %s, and the button works again', async (_, error, message) => {
		const requestDataExport = vi
			.fn<() => Promise<string>>()
			.mockRejectedValueOnce(error)
			.mockResolvedValueOnce('2026-01-02T03:04:05Z');
		const screen = await render(YourData, { deps: { requestDataExport } });
		await screen.getByRole('button', ask).click();
		await expect.element(screen.getByRole('alert')).toHaveTextContent(message);
		await screen.getByRole('button', ask).click();
		await expect.element(screen.getByRole('status')).toMatchTextContent(/^Request sent/);
		expect(screen.getByRole('alert').elements()).toHaveLength(0);
	});

	it('shows the network message for no answer', async () => {
		const requestDataExport = vi.fn(async () => {
			throw toAppError({
				kind: 'network',
				status: null,
				code: 'network_error',
				message: NETWORK,
				fields: {}
			});
		});
		const screen = await render(YourData, { deps: { requestDataExport } });
		await screen.getByRole('button', ask).click();
		await expect.element(screen.getByRole('alert')).toHaveTextContent(NETWORK);
	});

	it('is reachable and pressed with the keyboard alone', async () => {
		const requestDataExport = vi.fn(async () => '2026-01-02T03:04:05Z');
		const screen = await render(YourData, { deps: { requestDataExport } });
		await userEvent.tab();
		await expect.element(screen.getByRole('button', ask)).toHaveFocus();
		await userEvent.keyboard('{Enter}');
		await expect.element(screen.getByRole('status')).toMatchTextContent(/^Request sent/);
	});
});

describe('DataExportDownload (/account/export/[key])', () => {
	const download = { name: 'Download your data' };
	const FILE = '{"format_version":"1"}';

	it('calls nothing on load and shows the download button', async () => {
		const downloadDataExport = vi.fn(async () => FILE);
		const screen = await render(DataExportDownload, {
			key: 'k3y',
			deps: { downloadDataExport, saveDataExport: vi.fn() }
		});
		await expect
			.element(screen.getByRole('heading', { level: 1, name: 'Download your data' }))
			.toBeVisible();
		await expect.element(screen.getByRole('button', download)).toBeVisible();
		await new Promise((resolve) => setTimeout(resolve, 50));
		expect(downloadDataExport).not.toHaveBeenCalled();
	});

	it('downloads with the key, saves the file, and says the link no longer works', async () => {
		const downloadDataExport = vi.fn(async () => FILE);
		const save = vi.fn();
		const screen = await render(DataExportDownload, {
			key: 'k3y',
			deps: { downloadDataExport, saveDataExport: save }
		});
		await screen.getByRole('button', download).click();
		await expect
			.element(screen.getByRole('heading', { level: 1, name: 'Your data is saved' }))
			.toBeVisible();
		expect(downloadDataExport).toHaveBeenCalledWith('k3y');
		expect(save).toHaveBeenCalledWith(FILE);
		await expect
			.element(
				screen.getByText(
					`It's saved as ${DATA_EXPORT_FILENAME}. If the file didn't appear, press Save again. This link doesn't work anymore. To get a new copy, ask again on Copy of your data.`
				)
			)
			.toBeVisible();
		await expect
			.element(screen.getByRole('link', { name: 'Copy of your data' }))
			.toHaveAttribute('href', '/profile/data');
		expect(screen.getByRole('button', download).elements()).toHaveLength(0);
		await expect.element(screen.getByRole('heading', { level: 1 })).toHaveFocus();
	});

	it('shows a spinner and aria-busy while in flight, and a second press sends nothing', async () => {
		const answer = deferred<string>();
		const downloadDataExport = vi.fn(() => answer.promise);
		const screen = await render(DataExportDownload, {
			key: 'k3y',
			deps: { downloadDataExport, saveDataExport: vi.fn() }
		});
		const button = screen.getByRole('button', download);
		await button.click();
		await expect.element(button).toHaveAttribute('aria-busy', 'true');
		expect(button.element().querySelector('svg')).not.toBeNull();
		(button.element() as HTMLButtonElement).click();
		expect(downloadDataExport).toHaveBeenCalledTimes(1);
		answer.resolve(FILE);
		await expect
			.element(screen.getByRole('heading', { level: 1, name: 'Your data is saved' }))
			.toBeVisible();
	});

	it('says the link expired or was used on a 404, and links to ask again', async () => {
		const screen = await render(DataExportDownload, {
			key: 'used',
			deps: {
				downloadDataExport: vi.fn(async () => {
					throw openError(404, 'not_found');
				}),
				saveDataExport: vi.fn()
			}
		});
		await screen.getByRole('button', download).click();
		await expect
			.element(screen.getByRole('heading', { level: 1, name: "This link doesn't work anymore" }))
			.toBeVisible();
		await expect
			.element(
				screen.getByText(
					"It may have expired or been used already. Make sure you're signed in with the account that asked for it. You can ask for a new one on Copy of your data."
				)
			)
			.toBeVisible();
		await expect
			.element(screen.getByRole('link', { name: 'Copy of your data' }))
			.toHaveAttribute('href', '/profile/data');
		expect(screen.getByRole('button', download).elements()).toHaveLength(0);
	});

	it('shows the message on another error and lets the player try again', async () => {
		const downloadDataExport = vi
			.fn<(key: string) => Promise<string>>()
			.mockRejectedValueOnce(openError(500, 'error'))
			.mockResolvedValueOnce(FILE);
		const save = vi.fn();
		const screen = await render(DataExportDownload, {
			key: 'k3y',
			deps: { downloadDataExport, saveDataExport: save }
		});
		await screen.getByRole('button', download).click();
		await expect.element(screen.getByRole('alert')).toHaveTextContent(SERVER);
		expect(save).not.toHaveBeenCalled();
		await screen.getByRole('button', download).click();
		await expect
			.element(screen.getByRole('heading', { level: 1, name: 'Your data is saved' }))
			.toBeVisible();
		expect(save).toHaveBeenCalledTimes(1);
	});

	it('shows the throttled message on a 429', async () => {
		const screen = await render(DataExportDownload, {
			key: 'k3y',
			deps: {
				downloadDataExport: vi.fn(async () => {
					throw openError(429, 'throttled');
				}),
				saveDataExport: vi.fn()
			}
		});
		await screen.getByRole('button', download).click();
		await expect.element(screen.getByRole('alert')).toHaveTextContent(THROTTLED);
		await expect.element(screen.getByRole('button', download)).toBeVisible();
	});
});

describe('DataExportDownload with the keyboard alone', () => {
	it('reaches and presses Download, then Save again and Copy of your data', async () => {
		const FILE = '{"format_version":"1"}';
		const downloadDataExport = vi.fn(async () => FILE);
		const save = vi.fn();
		const screen = await render(DataExportDownload, {
			key: 'k3y',
			deps: { downloadDataExport, saveDataExport: save }
		});
		await userEvent.tab();
		await expect.element(screen.getByRole('button', { name: 'Download your data' })).toHaveFocus();
		await userEvent.keyboard('{Enter}');
		// The button is gone, so focus moves to the heading that says what happened.
		const heading = screen.getByRole('heading', { level: 1, name: 'Your data is saved' });
		await expect.element(heading).toHaveFocus();
		await userEvent.tab();
		await expect.element(screen.getByRole('button', { name: 'Save again' })).toHaveFocus();
		await userEvent.keyboard('{Enter}');
		await vi.waitFor(() => expect(save).toHaveBeenCalledTimes(2));
		await userEvent.tab();
		await expect.element(screen.getByRole('link', { name: 'Copy of your data' })).toHaveFocus();
		expect(downloadDataExport).toHaveBeenCalledTimes(1);
	});
});

describe('saveDataExport', () => {
	it('clicks a temporary download link to a JSON blob, then revokes the URL', async () => {
		vi.useFakeTimers({ toFake: ['setTimeout'] });
		try {
			const created: Blob[] = [];
			vi.spyOn(URL, 'createObjectURL').mockImplementation((blob) => {
				created.push(blob as Blob);
				return 'blob:mock-export';
			});
			const revoke = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
			const clicked: { href: string; download: string; inPage: boolean }[] = [];
			vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
				this: HTMLAnchorElement
			) {
				clicked.push({
					href: this.getAttribute('href') ?? '',
					download: this.download,
					inPage: document.body.contains(this)
				});
			});

			saveDataExport('{"format_version":"1"}');

			expect(clicked).toEqual([
				{ href: 'blob:mock-export', download: 'open-data-export.json', inPage: true }
			]);
			expect(created[0].type).toBe('application/json');
			expect(await created[0].text()).toBe('{"format_version":"1"}');
			expect(document.querySelector('a[download]')).toBeNull();
			expect(revoke).not.toHaveBeenCalled();
			vi.advanceTimersByTime(REVOKE_AFTER_MS);
			expect(revoke).toHaveBeenCalledWith('blob:mock-export');
		} finally {
			vi.useRealTimers();
		}
	});
});
