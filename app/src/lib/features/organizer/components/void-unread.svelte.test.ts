/**
 * After "already being voided", a failed read of the other void was hidden while the page held an
 * older void that had finished. The page showed the old result as the latest and offered the button.
 */
import { cleanup, render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { AppError, type AppErrorKind } from '#lib/api/index.js';
import type { UploadVoid } from '#lib/domain/index.js';
import { session } from '#lib/features/auth/index.js';
import { LEAGUE, eventMatch, signInMember } from '../event-match-testing.js';
import * as services from '../services.js';
import { FILE, uploadSummary, uploadVoid } from '../upload-testing.js';
import UploadPage from './upload-page.svelte';

vi.mock('../services.js', async (importOriginal) => ({
	...(await importOriginal<typeof import('../services.js')>()),
	findOrganizerEvent: vi.fn(),
	findEventUpload: vi.fn(),
	listUploadMatches: vi.fn(),
	getUploadVoid: vi.fn(),
	voidUpload: vi.fn()
}));
const mocked = vi.mocked(services);

const older = uploadVoid({ total: 2, voided: 1, refused: 1 });
const second = { createdAt: '2026-12-13T12:00:00Z', total: 1 };
const running = uploadVoid({ ...second, status: 'running', voided: 0, finishedAt: null });
const failure = (kind: AppErrorKind) =>
	new AppError({ kind, status: null, code: kind, message: 'x', fields: {} });

beforeEach(() => {
	vi.resetAllMocks();
	mocked.findOrganizerEvent.mockResolvedValue({ ...LEAGUE, endDate: '2099-12-14' });
	mocked.findEventUpload.mockResolvedValue(uploadSummary());
	mocked.listUploadMatches.mockResolvedValue([eventMatch()]);
	mocked.getUploadVoid.mockResolvedValue(older);
	mocked.voidUpload.mockRejectedValue(failure('conflict'));
	signInMember();
});
afterEach(async () => {
	await cleanup();
	session.reset();
});

const open = () => render(UploadPage, { code: LEAGUE.code, file: FILE });
const section = () => page.getByRole('region', { name: 'Void this upload' });
const control = () => page.getByRole('button', { name: 'Void this upload' });
const dialog = () => page.getByRole('dialog', { name: 'Void this upload?' });
const progress = () => page.getByTestId('void-progress');
const unread = () => section().getByText("We couldn't check whether this upload is being voided.");
const uploadNow = () => progress().getByText(/You can\s+upload the right file/);

/** Sends, gets the 409 because of the other void, and closes the dialog. */
async function refuseAndClose() {
	await control().click();
	await dialog().getByRole('textbox', { name: 'Reason' }).fill('The wrong file.');
	await dialog().getByRole('button', { name: 'Void the upload' }).click();
	await expect.element(dialog().getByRole('alert')).toBeVisible();
	await dialog().getByRole('button', { name: 'Close' }).first().click();
	await expect.element(dialog()).not.toBeInTheDocument();
}

it.each(['server', 'network'] as const)(
	'says that it could not check after a 409, with an older void on screen (%s)',
	async (kind) => {
		await open();
		await expect.element(uploadNow()).toBeVisible();
		mocked.getUploadVoid.mockRejectedValue(failure(kind));
		await refuseAndClose();
		await expect.element(control()).not.toBeInTheDocument();
		await expect.element(unread()).toBeVisible();
		await expect.element(control()).not.toBeInTheDocument();
		await expect.element(uploadNow()).not.toBeInTheDocument();
		await expect.poll(() => section().element().contains(document.activeElement)).toBe(true);

		mocked.getUploadVoid.mockResolvedValue(running);
		await section().getByRole('button', { name: 'Try again' }).click();
		await expect.element(progress().getByText('0 of 1 match done.')).toBeVisible();
		await expect.element(progress()).toHaveFocus();
		await expect.element(control()).not.toBeInTheDocument();
	}
);

it('waits with the button while the read after a 409 is out', async () => {
	await open();
	await expect.element(control()).toBeVisible();
	let answer: (run: UploadVoid) => void = () => {};
	mocked.getUploadVoid.mockReturnValue(new Promise((resolve) => (answer = resolve)));
	await refuseAndClose();
	await expect.element(control()).not.toBeInTheDocument();
	await expect.element(uploadNow()).not.toBeInTheDocument();
	answer(uploadVoid({ ...second, voided: 0, refused: 1 }));
	await expect.element(control()).toBeVisible();
	await expect.element(uploadNow()).toBeVisible();
});

it.each([
	['no void', null],
	['a finished void', older]
])('keeps the button during an ordinary re-read, with %s', async (_, run) => {
	const checking = uploadSummary({ status: 'pending', processedAt: null });
	mocked.findEventUpload.mockResolvedValue(checking);
	mocked.getUploadVoid.mockResolvedValue(run);
	await open();
	await expect.element(control()).toBeVisible();
	let fail: (error: unknown) => void = () => {};
	mocked.getUploadVoid.mockReturnValue(new Promise((_, reject) => (fail = reject)));
	const reads = mocked.getUploadVoid.mock.calls.length;
	const before = control().element();
	await page.getByRole('button', { name: 'Check again' }).click();
	await vi.waitFor(() => expect(mocked.getUploadVoid).toHaveBeenCalledTimes(reads + 1));
	await expect.poll(() => mocked.findEventUpload.mock.calls.length).toBeGreaterThan(1);
	expect(before.isConnected).toBe(true);
	fail(failure('server'));
	await expect.element(unread()).toBeVisible();
	await expect.element(control()).not.toBeInTheDocument();
});
