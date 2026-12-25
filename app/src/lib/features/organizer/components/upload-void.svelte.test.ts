/** Voiding a whole upload from its page (plan `uploaded-matches`, criteria 7 to 12). */
import { cleanup, render } from 'vitest-browser-svelte';
import { page, userEvent } from 'vitest/browser';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppError, MFA_REQUIRED, type AppErrorKind } from '#lib/api/index.js';
import type { EventMatch, UploadSummary, UploadVoid } from '#lib/domain/index.js';
import { ReauthCancelled, session } from '#lib/features/auth/index.js';
import {
	IN_TRIAL,
	LEAGUE,
	eventMatch,
	matchCode,
	playedByMember,
	signInMember
} from '../event-match-testing.js';
import * as services from '../services.js';
import { FILE, uploadSummary, uploadVoid } from '../upload-testing.js';
import { formatWhen } from '../verification-format.js';
import UploadPage from './upload-page.svelte';

vi.mock('../services.js', async (importOriginal) => ({
	...(await importOriginal<typeof import('../services.js')>()),
	findOrganizerEvent: vi.fn(),
	findEventUpload: vi.fn(),
	listUploadMatches: vi.fn(),
	getUploadVoid: vi.fn(),
	voidUpload: vi.fn(),
	noteVoidedUpload: vi.fn()
}));
const mocked = vi.mocked(services);

/** Today, so its age as a match does not change with the day the test runs. */
const TODAY = new Date().toISOString().slice(0, 10);
const match = (n: number, overrides: Partial<EventMatch> = {}) =>
	eventMatch({ code: matchCode(`7QK2H9WD3N${n}`), playedOn: TODAY, ...overrides });
const running = (overrides: Partial<UploadVoid> = {}) =>
	uploadVoid({ status: 'running', voided: 1, finishedAt: null, ...overrides });
const appError = (kind: AppErrorKind, code: string = kind, status: number | null = null) =>
	new AppError({ kind, status, code, message: 'The backend says no.', fields: {} });

function answers(matches: EventMatch[], upload: UploadSummary = uploadSummary()) {
	mocked.findEventUpload.mockResolvedValue(upload);
	mocked.listUploadMatches.mockResolvedValue(matches);
}
const eventEnds = (endDate: string) =>
	mocked.findOrganizerEvent.mockResolvedValue({ ...LEAGUE, endDate });

beforeEach(() => {
	vi.resetAllMocks();
	eventEnds('2099-12-14');
	mocked.getUploadVoid.mockResolvedValue(null);
	signInMember();
});
afterEach(async () => {
	await cleanup();
	session.reset();
});

const open = () => render(UploadPage, { code: LEAGUE.code, file: FILE });
const table = () => page.getByRole('table', { name: 'Matches of this upload' });
const control = () => page.getByRole('button', { name: 'Void this upload' });
const dialog = () => page.getByRole('dialog', { name: 'Void this upload?' });
const reason = () => dialog().getByRole('textbox', { name: 'Reason' });
const send = () => dialog().getByRole('button', { name: 'Void the upload' });
const progress = () => page.getByTestId('void-progress');

async function openDialog() {
	await open();
	await control().click();
	await expect.element(reason()).toHaveFocus();
}
async function submit() {
	await reason().fill('The wrong file.');
	await send().click();
}

describe('the button', () => {
	it('is there while a match that is not voided is left', async () => {
		answers([match(1), match(2, { status: 'voided' })]);
		await open();
		await expect.element(control()).toBeVisible();
	});

	it('is there for a file still being checked, with no match yet', async () => {
		answers([], uploadSummary({ status: 'pending', recorded: 0 }));
		await open();
		await expect.element(control()).toBeVisible();
	});

	it('is not there once every match is voided', async () => {
		answers([match(1, { status: 'voided' })]);
		await open();
		await expect.element(table()).toBeVisible();
		await expect
			.element(page.getByRole('heading', { name: 'Void this upload' }))
			.not.toBeInTheDocument();
	});

	it('gives way to a sentence once the Event ended more than 30 days ago', async () => {
		eventEnds('2020-01-01');
		answers([match(1)]);
		await open();
		await expect
			.element(page.getByText(/^This Event ended more than 30 days ago, so its uploads/))
			.toBeVisible();
		await expect.element(control()).not.toBeInTheDocument();
	});

	it('gives way to a sentence when the trial leaves nothing to void', async () => {
		signInMember(IN_TRIAL);
		answers([match(1)]);
		await open();
		await expect.element(page.getByText(/^Your organizer is in its trial/)).toBeVisible();
		await expect.element(control()).not.toBeInTheDocument();
	});

	it('gives way to a sentence when only disputed matches the member played in are left', async () => {
		answers([playedByMember({ status: 'disputed' })]);
		await open();
		await expect.element(page.getByText(/another member of your organizer/)).toBeVisible();
		await expect.element(control()).not.toBeInTheDocument();
	});

	it.each([
		['something', [match(1)], 1],
		['nothing', [match(1, { status: 'voided' })], 0]
	])('is not there while the first read is out, with %s left', async (_, matches, sections) => {
		answers(matches);
		mocked.getUploadVoid.mockReturnValue(new Promise(() => {}));
		await open();
		await expect.element(page.getByRole('heading', { name: 'Matches' })).toBeVisible();
		expect(page.getByRole('region', { name: 'Void this upload' }).elements()).toHaveLength(
			sections
		);
		await expect.element(control()).not.toBeInTheDocument();
	});

	it('leaves only the dated result when a lost void leaves nothing while its state is read', async () => {
		const pending = uploadSummary({ status: 'pending', processedAt: null });
		answers([match(1)], pending);
		mocked.getUploadVoid.mockResolvedValue(uploadVoid());
		await openDialog();
		mocked.voidUpload.mockRejectedValue(appError('server', 'x', 500));
		mocked.getUploadVoid.mockReturnValue(new Promise(() => {}));
		await submit();
		await expect.element(dialog().getByRole('alert')).toBeVisible();
		await dialog().getByRole('button', { name: 'Cancel' }).click();
		answers([match(1, { status: 'voided' })], uploadSummary({ status: 'failed' }));
		mocked.getUploadVoid.mockReturnValue(new Promise(() => {}));
		await page.getByRole('button', { name: 'Check again' }).click();
		await expect.element(page.getByTestId('now-voided')).toHaveTextContent('1');
		await expect.element(progress().getByText(/^The void finished/)).toBeVisible();
		await expect.element(page.getByText('upload the right file')).not.toBeInTheDocument();
		await expect
			.element(page.getByRole('region', { name: 'Void this upload' }))
			.not.toBeInTheDocument();
	});

	it('waits until the app knows whether a void runs, and tries that again', async () => {
		answers([match(1)]);
		mocked.getUploadVoid.mockRejectedValueOnce(appError('server', 'x', 500));
		await open();
		await expect
			.element(page.getByText("We couldn't check whether this upload is being voided."))
			.toBeVisible();
		await expect.element(control()).not.toBeInTheDocument();
		await page.getByRole('button', { name: 'Try again' }).click();
		await expect.element(control()).toBeVisible();
	});
});

describe('the dialog', () => {
	it('says how many matches at most, what it means, and to wait', async () => {
		answers([match(1), match(2), match(3, { status: 'voided' })]);
		await openDialog();
		await expect
			.element(dialog())
			.toHaveAccessibleDescription(
				`This voids up to 2 matches from the file uploaded ${formatWhen(uploadSummary().createdAt)}. Voided matches don't count, and their players are told.`
			);
		await expect.element(dialog().getByText(/^Wait until the void has finished/)).toBeVisible();
		await expect.element(reason()).toHaveAccessibleDescription(/player/);
		expect(dialog().element().textContent).not.toMatch(/30 days|trial/);
	});

	it('says which matches are too old to upload again', async () => {
		answers([match(1, { playedOn: '2020-01-01' }), match(2)]);
		await openDialog();
		await expect
			.element(
				dialog().getByText(
					"1 of these matches was played more than 30 days ago, so you can't upload it again. If the match took place, correct it instead."
				)
			)
			.toBeVisible();
	});

	it('says what the trial leaves out, and offers no correction there', async () => {
		signInMember(IN_TRIAL);
		answers([match(1, { status: 'pending', playedOn: '2020-01-01' }), match(2)]);
		await openDialog();
		await expect.element(dialog()).toHaveAccessibleDescription(/^This voids up to 1 match from/);
		await expect
			.element(
				dialog().getByText(
					"Your organizer is in its trial. Only matches still waiting for confirmation are voided, and you can't correct any."
				)
			)
			.toBeVisible();
		expect(dialog().element().textContent).not.toContain('correct it instead');
	});

	it('says that a file still being checked stops there', async () => {
		answers([match(1)], uploadSummary({ status: 'pending' }));
		await openDialog();
		await expect
			.element(dialog().getByText(/^The file is still being checked. No more of its rows/))
			.toBeVisible();
	});

	it('wants a reason', async () => {
		answers([match(1)]);
		await openDialog();
		await send().click();
		await expect.element(reason()).toHaveFocus();
		await expect.element(reason()).toHaveAttribute('aria-invalid', 'true');
		expect(mocked.voidUpload).not.toHaveBeenCalled();
	});

	it('keeps the reason when the two-factor step is cancelled', async () => {
		answers([match(1)]);
		mocked.voidUpload.mockRejectedValueOnce(new ReauthCancelled());
		await openDialog();
		await submit();
		await vi.waitFor(() => expect(mocked.voidUpload).toHaveBeenCalledOnce());
		await expect.element(send()).toBeEnabled();
		await expect.element(reason()).toHaveValue('The wrong file.');
		await expect.element(dialog().getByRole('alert')).not.toBeInTheDocument();
	});

	it.each([
		['not_found', 'not_found', /^You can't void this upload/, true],
		['conflict', 'change_window_closed', /^This Event ended more than 30 days ago/, true],
		['conflict', 'conflict', /^This upload is already being voided/, true],
		['forbidden', MFA_REQUIRED, /^The backend says no/, true],
		['server', 'x', /^We can't tell if the void started/, false],
		['network', 'x', /^We can't tell if the void started/, false],
		['throttled', 'x', /too many|Too many/i, false]
	] as const)('shows a %s refusal (%s) next to the reason', async (kind, code, text, over) => {
		answers([match(1)]);
		mocked.voidUpload.mockRejectedValue(appError(kind, code));
		await openDialog();
		await submit();
		const alert = dialog().getByRole('alert');
		await expect.element(alert.getByText(text)).toBeVisible();
		await expect.element(alert).toHaveFocus();
		await expect.element(reason()).toHaveValue('The wrong file.');
		if (over) await expect.element(send()).not.toBeInTheDocument();
		else await expect.element(send()).toBeVisible();
	});

	it('shows the void that is running after a conflict', async () => {
		answers([match(1)]);
		mocked.voidUpload.mockRejectedValue(appError('conflict', 'conflict', 409));
		await openDialog();
		mocked.getUploadVoid.mockResolvedValue(running());
		await submit();
		await expect.element(dialog().getByRole('alert')).toBeVisible();
		await dialog().getByRole('button', { name: 'Close' }).first().click();
		await expect.element(progress()).toHaveFocus();
		await expect.element(progress().getByText('1 of 4 matches done.')).toBeVisible();
	});
});

describe('the void', () => {
	it('shows how far it is, then what it did, and reads the matches again', async () => {
		answers([match(1), match(2)]);
		mocked.voidUpload.mockResolvedValue(running({ total: 2, voided: 0 }));
		await openDialog();
		mocked.getUploadVoid.mockResolvedValue(running({ total: 2, voided: 1 }));
		await submit();
		expect(mocked.voidUpload).toHaveBeenCalledExactlyOnceWith(FILE, 'The wrong file.');
		await expect.element(dialog()).not.toBeInTheDocument();
		await expect.element(progress()).toHaveFocus();
		await expect.element(progress().getByText('1 of 2 matches done.')).toBeVisible();
		await expect.element(control()).not.toBeInTheDocument();
		answers([match(1, { status: 'voided' }), match(2, { status: 'voided' })]);
		mocked.getUploadVoid.mockResolvedValue(uploadVoid({ total: 2, voided: 2 }));
		await expect.element(progress().getByText('2 matches voided.')).toBeVisible();
		await expect.element(page.getByTestId('now-voided')).toHaveTextContent('2');
		expect(mocked.noteVoidedUpload).toHaveBeenCalled();
		await expect
			.element(progress().getByRole('link', { name: 'upload the right file' }))
			.toHaveAttribute('href', `/organizer/events/${LEAGUE.code}#upload-results`);
	});

	it('follows one that was running when the page opened', async () => {
		answers([match(1)]);
		mocked.getUploadVoid.mockResolvedValue(running({ total: 1, voided: 0 }));
		await open();
		await expect.element(progress().getByText('0 of 1 match done.')).toBeVisible();
		await expect.element(control()).not.toBeInTheDocument();
	});

	it('says what it left and why, and links the corrected matches with their status', async () => {
		answers([match(1, { status: 'voided' })]);
		mocked.getUploadVoid.mockResolvedValue(
			uploadVoid({ total: 5, voided: 1, alreadyVoided: 2, refused: 2, correctedMatches: ['M-NEW'] })
		);
		await open();
		await expect.element(progress().getByText('1 match voided.')).toBeVisible();
		// Some are left, so it doesn't say that the upload is voided.
		await expect.element(progress().getByText(/^The void finished /)).toBeVisible();
		await expect.element(progress().getByText('2 were voided before.')).toBeVisible();
		await expect.element(progress().getByText(/^2 were left as they are/)).toBeVisible();
		await expect
			.element(progress().getByRole('link', { name: 'M-NEW' }))
			.toHaveAttribute('href', `/organizer/events/${LEAGUE.code}/matches/M-NEW`);
		expect(progress().element().textContent).not.toMatch(/\bcounts?\b/i);
		expect(mocked.noteVoidedUpload).not.toHaveBeenCalled();
	});

	it('does not offer another upload once the window is closed', async () => {
		eventEnds('2020-01-01');
		answers([match(1, { status: 'voided' })]);
		mocked.getUploadVoid.mockResolvedValue(uploadVoid());
		await open();
		await expect.element(progress().getByText('4 matches voided.')).toBeVisible();
		await expect.element(progress().getByRole('link')).not.toBeInTheDocument();
	});

	it('offers Check again when it could not read how far it is', async () => {
		answers([match(1)]);
		mocked.getUploadVoid
			.mockResolvedValueOnce(running())
			.mockRejectedValueOnce(appError('server', 'x', 500));
		await open();
		await expect.element(progress().getByText("We couldn't read how far it is.")).toBeVisible();
		mocked.getUploadVoid.mockResolvedValue(uploadVoid());
		await progress().getByRole('button', { name: 'Check again' }).click();
		await expect.element(progress().getByText('4 matches voided.')).toBeVisible();
		await expect.element(progress()).toHaveFocus();
	});

	it('can be started again when matches are left after one', async () => {
		answers([match(1)]);
		mocked.getUploadVoid.mockResolvedValue(uploadVoid());
		mocked.voidUpload.mockResolvedValue(running());
		await openDialog();
		await submit();
		await vi.waitFor(() => expect(mocked.voidUpload).toHaveBeenCalledWith(FILE, 'The wrong file.'));
	});

	it('drops the answer when another account signed in meanwhile', async () => {
		answers([match(1)]);
		let late: (run: UploadVoid) => void = () => {};
		mocked.voidUpload.mockReturnValue(new Promise((resolve) => (late = resolve)));
		await openDialog();
		await submit();
		await vi.waitFor(() => expect(mocked.voidUpload).toHaveBeenCalledOnce());
		session.apply({ status: 'signed_in', email: 'other@example.com' });
		late(running());
		await expect.element(dialog()).not.toBeInTheDocument();
		await expect.element(progress()).not.toBeInTheDocument();
		expect(mocked.noteVoidedUpload).not.toHaveBeenCalled();
	});

	it('works with the keyboard alone', async () => {
		answers([match(1)]);
		mocked.voidUpload.mockResolvedValue(running());
		mocked.getUploadVoid.mockResolvedValueOnce(null).mockResolvedValue(running());
		await open();
		await expect.element(control()).toBeVisible();
		(control().element() as HTMLElement).focus();
		await userEvent.keyboard('{Enter}');
		await expect.element(reason()).toHaveFocus();
		await userEvent.keyboard('The wrong file.{Tab}{Tab}{Enter}');
		await expect.element(progress()).toHaveFocus();
	});
});
