/**
 * Whether the page knows the void's state, after a send with no clear answer and after a failed
 * read. An unclear send was never read again, so an older result stood as the latest and the button
 * stayed. A failed read said nothing on an upload with nothing left to void.
 */
import { cleanup, render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { AppError, type AppErrorKind } from '#lib/api/index.js';
import type { EventMatch, UploadVoid } from '#lib/domain/index.js';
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
const over = uploadVoid({ ...second, voided: 1, refused: 0 });
const failure = (kind: AppErrorKind) =>
	new AppError({ kind, status: null, code: kind, message: 'x', fields: {} });
const pending = uploadSummary({ status: 'pending', processedAt: null });
const left = [eventMatch()];
const none = [eventMatch({ status: 'voided' })];

function answers(matches: EventMatch[], run: UploadVoid | null | Error, upload = uploadSummary()) {
	mocked.findEventUpload.mockResolvedValue(upload);
	mocked.listUploadMatches.mockResolvedValue(matches);
	reads(run);
}
const reads = (run: UploadVoid | null | Error) =>
	mocked.getUploadVoid.mockImplementation(async () => {
		if (run instanceof Error) throw run;
		return run;
	});

beforeEach(() => {
	vi.resetAllMocks();
	mocked.findOrganizerEvent.mockResolvedValue({ ...LEAGUE, endDate: '2099-12-14' });
	mocked.voidUpload.mockRejectedValue(failure('server'));
	signInMember();
});
afterEach(async () => {
	await cleanup();
	session.reset();
});

const open = () => render(UploadPage, { code: LEAGUE.code, file: FILE });
const control = () => page.getByRole('button', { name: 'Void this upload' });
const dialog = () => page.getByRole('dialog', { name: 'Void this upload?' });
const submit = () => dialog().getByRole('button', { name: 'Void the upload' });
const progress = () => page.getByTestId('void-progress');
const unread = () => page.getByText("We couldn't check whether this upload is being voided.");
const uploadNow = () => progress().getByText(/You can\s+upload the right file/);
const tryAgain = () => page.getByRole('button', { name: 'Try again' });
const cantTell = () => dialog().getByText(/^We can't tell if the void started/);
const title = () => page.getByRole('heading', { level: 1 });

async function send() {
	await control().click();
	await dialog().getByRole('textbox', { name: 'Reason' }).fill('The wrong file.');
	await submit().click();
}
async function cancel() {
	await dialog().getByRole('button', { name: 'Cancel' }).click();
	await expect.element(dialog()).not.toBeInTheDocument();
}
/** The message once, and nothing that needs the state. */
async function expectUnread() {
	await expect.element(unread()).toBeVisible();
	expect(unread().elements()).toHaveLength(1);
	expect(tryAgain().elements()).toHaveLength(1);
	await expect.element(control()).not.toBeInTheDocument();
	await expect.element(uploadNow()).not.toBeInTheDocument();
}

it.each([
	['a server error', failure('server')],
	['a network error', failure('network')],
	['a cause the app does not know', new Error('x')]
])('does not know the state after a send lost to %s, with an older void', async (_, cause) => {
	answers(left, older);
	await open();
	await expect.element(uploadNow()).toBeVisible();
	mocked.voidUpload.mockRejectedValue(cause);
	reads(failure('server'));
	await send();
	await expect.element(cantTell()).toBeVisible();
	await cancel();
	await expectUnread();
	await expect
		.poll(() => unread().element().closest('section')?.contains(document.activeElement))
		.toBe(true);
	reads(running);
	await tryAgain().click();
	await expect.element(progress().getByText('0 of 1 match done.')).toBeVisible();
	await expect.element(progress()).toHaveFocus();
});

it('waits with the button after an unclear send while the read is out', async () => {
	answers(left, older, pending);
	await open();
	await expect.element(control()).toBeVisible();
	// A read from before the send, which lands after it.
	const landing: ((run: UploadVoid) => void)[] = [];
	mocked.getUploadVoid.mockImplementation(() => new Promise((resolve) => landing.push(resolve)));
	await page.getByRole('button', { name: 'Check again' }).click();
	await vi.waitFor(() => expect(landing).toHaveLength(1));
	await send();
	await expect.element(cantTell()).toBeVisible();
	await vi.waitFor(() => expect(landing).toHaveLength(2));
	landing[0](older);
	await cancel();
	await expect.element(control()).not.toBeInTheDocument();
	await expect.element(uploadNow()).not.toBeInTheDocument();
	landing[1](running);
	await expect.element(progress().getByText('0 of 1 match done.')).toBeVisible();
	await expect.element(progress()).toHaveFocus();
});

it('closes the dialog for a void that turns out to run, and moves focus to it', async () => {
	answers(left, older);
	await open();
	await expect.element(control()).toBeVisible();
	reads(running);
	await send();
	await expect.element(progress().getByText('0 of 1 match done.')).toBeVisible();
	await expect.element(dialog()).not.toBeInTheDocument();
	await expect.element(progress()).toHaveFocus();
});

it('closes the dialog when the void is over and left nothing', async () => {
	answers(left, null);
	await open();
	await expect.element(control()).toBeVisible();
	answers(none, over);
	await send();
	await expect.element(progress().getByText('1 match voided.')).toBeVisible();
	await expect.element(dialog()).not.toBeInTheDocument();
	await expect.element(progress()).toHaveFocus();
});

it('can send again from the open dialog, or go back to the button', async () => {
	answers(left, older);
	await open();
	await send();
	await expect.element(cantTell()).toBeVisible();
	await cancel();
	await expect.element(control()).toHaveFocus();
	await expect.element(uploadNow()).toBeVisible();
	await send();
	await expect.element(cantTell()).toBeVisible();
	mocked.voidUpload.mockResolvedValue(running);
	reads(running);
	await submit().click();
	await expect.element(dialog()).not.toBeInTheDocument();
	await expect.element(progress().getByText('0 of 1 match done.')).toBeVisible();
	await expect.element(progress()).toHaveFocus();
});

it('still knows the state when nothing was sent', async () => {
	answers(left, older);
	await open();
	await expect.element(control()).toBeVisible();
	const before = mocked.getUploadVoid.mock.calls.length;
	mocked.voidUpload.mockRejectedValue(new services.VoidNotSent());
	await send();
	await expect.element(dialog().getByText(/^The void wasn't sent/)).toBeVisible();
	await cancel();
	await expect.element(control()).toBeVisible();
	await expect.element(uploadNow()).toBeVisible();
	expect(mocked.getUploadVoid).toHaveBeenCalledTimes(before);
});

it('does not say that nothing was sent when an earlier send may have started a void', async () => {
	answers(left, older);
	await open();
	await expect.element(control()).toBeVisible();
	reads(failure('server'));
	await send();
	await expect.element(cantTell()).toBeVisible();
	mocked.voidUpload.mockRejectedValue(new services.VoidNotSent());
	await submit().click();
	await expect.poll(() => mocked.voidUpload.mock.calls.length).toBe(2);
	await expect.element(cantTell()).toBeVisible();
	await expect.element(dialog().getByText(/^The void wasn't sent/)).not.toBeInTheDocument();
});

it.each([
	['a finished void', older, () => progress()],
	['no void', null, () => title()]
])('says that the first read failed with nothing left to void, then finds %s', async (...args) => {
	const [, run, focused] = args;
	answers(none, failure('server'));
	await open();
	await expectUnread();
	// Try again, and it fails once more.
	await tryAgain().click();
	await expect.poll(() => mocked.getUploadVoid.mock.calls.length).toBeGreaterThan(1);
	await expectUnread();
	reads(run);
	await tryAgain().click();
	await expect.element(unread()).not.toBeInTheDocument();
	await expect.element(tryAgain()).not.toBeInTheDocument();
	await expect.element(focused()).toHaveFocus();
	await expect
		.element(page.getByRole('region', { name: 'Void this upload' }))
		.not.toBeInTheDocument();
});

it('says that a later read failed when the reload left nothing to void', async () => {
	answers(left, older, pending);
	await open();
	await expect.element(control()).toBeVisible();
	answers(none, failure('server'), uploadSummary({ status: 'failed' }));
	await page.getByRole('button', { name: 'Check again' }).click();
	await expect.element(page.getByTestId('now-voided')).toHaveTextContent('1');
	await expectUnread();
	await expect.element(progress().getByText('1 match voided.')).toBeVisible();
});

it('says it next to the sentence for a closed window', async () => {
	mocked.findOrganizerEvent.mockResolvedValue({ ...LEAGUE, endDate: '2020-01-01' });
	answers(left, failure('server'));
	await open();
	await expectUnread();
	await expect.element(page.getByText(/its uploads can no longer be voided/)).toBeVisible();
});

it('says it next to a final refusal', async () => {
	answers(left, null, pending);
	mocked.voidUpload.mockRejectedValue(failure('not_found'));
	await open();
	await send();
	await dialog().getByRole('button', { name: 'Close' }).first().click();
	const refusal = page.getByText(/^You can't void this upload/);
	await expect.element(refusal).toHaveFocus();
	reads(failure('server'));
	await page.getByRole('button', { name: 'Check again' }).click();
	await expectUnread();
	await expect.element(refusal).toBeVisible();
});

it('says it in one box for a void that runs', async () => {
	answers(left, running);
	await open();
	await expect.element(progress().getByText('0 of 1 match done.')).toBeVisible();
	reads(failure('server'));
	await expect.element(progress().getByText("We couldn't read how far it is.")).toBeVisible();
	await expect.element(unread()).not.toBeInTheDocument();
	await expect.element(control()).not.toBeInTheDocument();
	reads(over);
	await progress().getByRole('button', { name: 'Check again' }).click();
	await expect.element(control()).toBeVisible();
	await expect.element(uploadNow()).toBeVisible();
});
