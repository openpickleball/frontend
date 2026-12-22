/** The page of one upload (plan `uploaded-matches`, criteria 2 to 5, 11 and 14). */
import { cleanup, render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AGREEMENTS_REQUIRED, AGREEMENTS_REQUIRED_MESSAGE, AppError } from '#lib/api/index.js';
import type { EventMatch, UploadSummary } from '#lib/domain/index.js';
import { session } from '#lib/features/auth/index.js';
import { LEAGUE, eventMatch, matchCode, signInMember } from '../event-match-testing.js';
import * as services from '../services.js';
import { sampleResultsFile } from '../testing.js';
import { FILE, uploadSummary } from '../upload-testing.js';
import { formatWhen } from '../verification-format.js';
import UploadPage from './upload-page.svelte';

vi.mock('../services.js', async (importOriginal) => ({
	...(await importOriginal<typeof import('../services.js')>()),
	findOrganizerEvent: vi.fn(),
	findEventUpload: vi.fn(),
	listUploadMatches: vi.fn(),
	getResultsFile: vi.fn(),
	getUploadVoid: vi.fn()
}));
const mocked = vi.mocked(services);

const second = eventMatch({ code: matchCode('7QK2H9WD3N2'), status: 'voided' });
function answers(upload: UploadSummary | null, matches: EventMatch[] = [eventMatch(), second]) {
	mocked.findEventUpload.mockResolvedValue(upload);
	mocked.listUploadMatches.mockResolvedValue(matches);
}
const serverError = () =>
	new AppError({ kind: 'server', status: 500, code: 'x', message: 'x', fields: {} });

beforeEach(() => {
	vi.resetAllMocks();
	mocked.findOrganizerEvent.mockResolvedValue({ ...LEAGUE, endDate: '2099-12-14' });
	mocked.getUploadVoid.mockResolvedValue(null);
	signInMember();
});
afterEach(async () => {
	await cleanup();
	session.reset();
});

const open = () => render(UploadPage, { code: LEAGUE.code, file: FILE });
const summary = () => page.getByRole('region', { name: 'Summary' });
const table = () => page.getByRole('table', { name: 'Matches of this upload' });
const failedRows = () => page.getByRole('region', { name: 'Rows that failed' });

describe('UploadPage', () => {
	it('shows when it was uploaded, its counts, and the status of its matches now', async () => {
		answers(uploadSummary({ recorded: 9, duplicates: 3, failed: 0 }));
		await open();
		await expect.element(page.getByRole('heading', { level: 1 })).toHaveTextContent('Upload');
		await expect
			.element(page.getByText(`Uploaded ${formatWhen('2026-11-28T10:00:00Z')}`))
			.toBeVisible();
		await expect.element(summary().getByTestId('count-recorded')).toHaveTextContent('9');
		await expect.element(summary().getByTestId('count-duplicates')).toHaveTextContent('3');
		await expect.element(summary().getByTestId('now-confirmed')).toHaveTextContent('1');
		await expect.element(summary().getByTestId('now-voided')).toHaveTextContent('1');
		await expect.element(summary().getByTestId('now-pending')).toHaveTextContent('0');
		const trail = page.getByRole('navigation', { name: 'Breadcrumb' });
		await expect
			.element(trail.getByRole('link', { name: 'Event' }))
			.toHaveAttribute('href', `/organizer/events/${LEAGUE.code}`);
		expect(document.title).toBe('Upload · OPEN Pickleball');
		expect(mocked.findEventUpload).toHaveBeenCalledExactlyOnceWith(LEAGUE.code, FILE);
	});

	it('lists the matches with the status they have now, each with its page', async () => {
		answers(uploadSummary());
		await open();
		await expect.element(table().getByText('Voided')).toBeVisible();
		await expect
			.element(table().getByRole('link').first())
			.toHaveAttribute('href', `/organizer/events/${LEAGUE.code}/matches/${eventMatch().code}`);
	});

	it('shows the uploader the rows that failed, with every reason and no name', async () => {
		answers(uploadSummary({ failed: 1, canReadReport: true }));
		mocked.getResultsFile.mockResolvedValue(sampleResultsFile());
		await open();
		await expect.element(failedRows().getByText('Row 5')).toBeVisible();
		await expect
			.element(failedRows().getByText('teamAGame1, teamBGame1: A game cannot end in a tie.'))
			.toBeVisible();
		expect(failedRows().element().textContent).not.toContain('Row 2');
		await expect
			.element(page.getByRole('link', { name: 'Report' }))
			.toHaveAttribute('href', `/organizer/results-files/${FILE}`);
	});

	it('tells another member how many failed, and asks for no report', async () => {
		answers(uploadSummary({ failed: 3 }));
		await open();
		await expect
			.element(
				failedRows().getByText('3 rows failed. Only the member who uploaded the file can see why.')
			)
			.toBeVisible();
		await expect.element(page.getByRole('link', { name: 'Report' })).not.toBeInTheDocument();
		expect(mocked.getResultsFile).not.toHaveBeenCalled();
	});

	it('keeps the matches when the failed rows did not load, and tries again', async () => {
		answers(uploadSummary({ failed: 1, canReadReport: true }));
		mocked.getResultsFile.mockRejectedValueOnce(serverError());
		await open();
		await expect.element(failedRows().getByText("The failed rows didn't load.")).toBeVisible();
		await expect.element(table()).toBeVisible();
		mocked.getResultsFile.mockResolvedValue(sampleResultsFile());
		await failedRows().getByRole('button', { name: 'Try again' }).click();
		await expect.element(failedRows().getByText('Row 5')).toBeVisible();
	});

	it('says a file is still being checked, and reads it again on Check again', async () => {
		answers(uploadSummary({ status: 'pending', processedAt: null }), [eventMatch()]);
		await open();
		await expect.element(page.getByText('This file is still being checked.')).toBeVisible();
		await expect.element(table()).toBeVisible();
		answers(uploadSummary());
		await page.getByRole('button', { name: 'Check again' }).click();
		await expect.element(table().getByText('Voided')).toBeVisible();
		await expect
			.element(page.getByText('This file is still being checked.'))
			.not.toBeInTheDocument();
		await expect.element(page.getByRole('heading', { level: 1 })).toHaveFocus();
	});

	it('keeps what it shows when Check again fails, and says so', async () => {
		answers(uploadSummary({ status: 'pending', processedAt: null }), [eventMatch()]);
		await open();
		await expect.element(table()).toBeVisible();
		mocked.findEventUpload.mockRejectedValue(serverError());
		await page.getByRole('button', { name: 'Check again' }).click();
		await expect.element(page.getByText("We couldn't load this upload.")).toBeVisible();
		await expect.element(table()).toBeVisible();
	});

	it('says why a file failed as a whole', async () => {
		answers(uploadSummary({ status: 'failed', error: 'bad_header', recorded: 0 }), []);
		await open();
		await expect
			.element(page.getByText("The header row doesn't match the CSV format."))
			.toBeVisible();
		await expect.element(page.getByText('This upload recorded no matches.')).toBeVisible();
		await expect.element(failedRows()).not.toBeInTheDocument();
	});

	it('shows a file with only failed rows', async () => {
		answers(uploadSummary({ recorded: 0, failed: 1, canReadReport: true }), []);
		mocked.getResultsFile.mockResolvedValue(sampleResultsFile());
		await open();
		await expect.element(page.getByText('This upload recorded no matches.')).toBeVisible();
		await expect.element(failedRows().getByText('Row 5')).toBeVisible();
	});

	it("says when the file isn't one of the Event's", async () => {
		answers(null);
		await open();
		await expect
			.element(page.getByText("We couldn't find this upload in this Event."))
			.toBeVisible();
		expect(mocked.listUploadMatches).not.toHaveBeenCalled();
	});

	it('says when it did not load, and tries again', async () => {
		answers(uploadSummary());
		mocked.listUploadMatches.mockRejectedValueOnce(serverError());
		await open();
		await expect.element(page.getByText("We couldn't load this upload.")).toBeVisible();
		await page.getByRole('button', { name: 'Try again' }).click();
		await expect.element(table()).toBeVisible();
	});

	it.each([
		['network', 'network', null, 'Check your connection, then try again.'],
		['forbidden', AGREEMENTS_REQUIRED, 403, AGREEMENTS_REQUIRED_MESSAGE]
	] as const)('says what helps after a %s error', async (kind, code, status, text) => {
		answers(uploadSummary());
		mocked.findEventUpload.mockRejectedValue(
			new AppError({ kind, status, code, message: 'x', fields: {} })
		);
		await open();
		await expect.element(page.getByText(text)).toBeVisible();
	});

	it('drops an answer for another account, and reads the upload again for the new one', async () => {
		let late: (upload: UploadSummary) => void = () => {};
		answers(uploadSummary());
		mocked.findEventUpload.mockReturnValueOnce(new Promise((resolve) => (late = resolve)));
		await open();
		await vi.waitFor(() => expect(mocked.findEventUpload).toHaveBeenCalledOnce());
		session.apply({ status: 'signed_in', email: 'other@example.com' });
		signInMember();
		session.apply({ status: 'signed_in', email: 'other@example.com' });
		session.organizers = [
			{
				organizer: LEAGUE.organizer,
				name: 'Larkspur Paddle League',
				role: 'admin',
				verified: true,
				verification_requested: false,
				in_trial: false,
				trial: null
			}
		];
		session.mfaEnrolled = true;
		await expect.element(table()).toBeVisible();
		late(uploadSummary({ recorded: 777 }));
		await new Promise((resolve) => setTimeout(resolve));
		await expect.element(summary().getByTestId('count-recorded')).toHaveTextContent('2');
	});

	it('asks for nothing about the upload without two-factor', async () => {
		session.mfaEnrolled = false;
		answers(uploadSummary());
		await open();
		await expect.element(page.getByRole('link', { name: /two-factor/i })).toBeVisible();
		expect(mocked.findEventUpload).not.toHaveBeenCalled();
		expect(mocked.getUploadVoid).not.toHaveBeenCalled();
	});

	it('never says that a match counts', async () => {
		answers(uploadSummary({ failed: 2 }));
		await open();
		await expect.element(table()).toBeVisible();
		expect(document.body.textContent).not.toMatch(/\bcounts?\b/i);
	});
});
