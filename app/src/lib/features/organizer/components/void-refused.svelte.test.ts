/**
 * After a refusal that would come again, "Void this upload" stayed, and lost the reason why. The
 * refusal now takes the button's place. After "already being voided" the button comes back.
 */
import { cleanup, render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { AppError, MFA_REQUIRED, type AppErrorKind } from '#lib/api/index.js';
import { session } from '#lib/features/auth/index.js';
import { LEAGUE, eventMatch, signInMember } from '../event-match-testing.js';
import * as services from '../services.js';
import { FILE, uploadSummary, uploadVoid } from '../upload-testing.js';
import { VoidPoller } from '../void-poller.svelte.js';
import UploadPage from './upload-page.svelte';
import VoidUpload from './void-upload.svelte';

vi.mock('../services.js', async (importOriginal) => ({
	...(await importOriginal<typeof import('../services.js')>()),
	findOrganizerEvent: vi.fn(),
	findEventUpload: vi.fn(),
	listUploadMatches: vi.fn(),
	getUploadVoid: vi.fn(),
	voidUpload: vi.fn()
}));
const mocked = vi.mocked(services);

beforeEach(() => {
	vi.resetAllMocks();
	mocked.findOrganizerEvent.mockResolvedValue({ ...LEAGUE, endDate: '2099-12-14' });
	mocked.findEventUpload.mockResolvedValue(uploadSummary());
	mocked.listUploadMatches.mockResolvedValue([eventMatch()]);
	mocked.getUploadVoid.mockResolvedValue(null);
	signInMember();
});
afterEach(async () => {
	await cleanup();
	session.reset();
});

const control = () => page.getByRole('button', { name: 'Void this upload' });
const dialog = () => page.getByRole('dialog', { name: 'Void this upload?' });
const section = () => page.getByRole('region', { name: 'Void this upload' });

async function refuse(kind: AppErrorKind, code: string) {
	mocked.voidUpload.mockRejectedValue(
		new AppError({ kind, status: null, code, message: 'The backend says no.', fields: {} })
	);
	await control().click();
	await dialog().getByRole('textbox', { name: 'Reason' }).fill('The wrong file.');
	await dialog().getByRole('button', { name: 'Void the upload' }).click();
	await expect.element(dialog().getByRole('alert')).toBeVisible();
}
const open = () => render(UploadPage, { code: LEAGUE.code, file: FILE });
async function close() {
	await dialog().getByRole('button', { name: 'Close' }).first().click();
	await expect.element(dialog()).not.toBeInTheDocument();
}

it('puts the refusal in place of the button, with focus', async () => {
	await open();
	await refuse('not_found', 'not_found');
	await close();
	const text = section().getByText(/^You can't void this upload/);
	await expect.element(text).toBeVisible();
	await expect.element(text).toHaveFocus();
	await expect.element(control()).not.toBeInTheDocument();
});

it('keeps the link to two-factor setup', async () => {
	// The part alone, because the page asks for two-factor itself once it knows there is none.
	session.mfaEnrolled = false;
	const poller = new VoidPoller(FILE, { read: async () => null });
	poller.start();
	await render(VoidUpload, {
		event: { ...LEAGUE, endDate: '2099-12-14' },
		upload: uploadSummary(),
		matches: [eventMatch()],
		poller,
		onclosed: () => {}
	});
	await refuse('forbidden', MFA_REQUIRED);
	await close();
	await expect.element(section().getByText('The backend says no.')).toHaveFocus();
	await expect
		.element(section().getByRole('link', { name: 'Set up two-factor' }))
		.toHaveAttribute('href', '/profile/two-factor');
	await expect.element(control()).not.toBeInTheDocument();
});

it('offers the button again once the void of another member is over', async () => {
	await open();
	await refuse('conflict', 'conflict');
	mocked.getUploadVoid.mockResolvedValue(uploadVoid({ voided: 0, refused: 4 }));
	await close();
	await expect.element(control()).toBeVisible();
});
