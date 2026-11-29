import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import { AppError } from '#lib/api/index.js';
import type { ResultsFile } from '#lib/domain/index.js';
import { session } from '#lib/features/auth/index.js';
import { CHECKING, REPORT_ERROR, REPORT_NOT_FOUND, UPLOAD_NEEDS_TWO_FACTOR } from '../copy.js';
import * as services from '../services.js';
import { RECORDED_MATCH, pendingFile, sampleResultsFile } from '../testing.js';
import ResultsFilePage from './results-file-page.svelte';

vi.mock('../services.js', async (importOriginal) => ({
	...(await importOriginal<typeof import('../services.js')>()),
	getResultsFile: vi.fn()
}));
const read = vi.mocked(services.getResultsFile);

const appError = (status: number, kind: AppError['kind'], code: string) =>
	new AppError({ kind, status, code, message: 'x', fields: {} });

beforeEach(() => {
	vi.resetAllMocks();
	session.apply({ status: 'signed_in', email: 'manager@example.com' });
	session.mfaEnrolled = true;
});
afterEach(() => session.reset());

describe('ResultsFilePage', () => {
	it('says the file is being checked, then shows the report once it is done', async () => {
		const done = sampleResultsFile();
		read
			.mockResolvedValueOnce(
				pendingFile({ rows: done.rows.slice(0, 2), recorded: 1, duplicates: 1 })
			)
			.mockResolvedValueOnce(done);
		await render(ResultsFilePage, { code: 'F-MOCK-0001' });
		await expect.element(page.getByRole('heading', { level: 1 })).toHaveTextContent('Results file');
		await expect.element(page.getByText(CHECKING)).toBeVisible();
		await expect.element(page.getByText('2 rows checked so far.')).toBeVisible();
		await expect.element(page.getByRole('table')).toBeVisible();
		await expect.element(page.getByText(CHECKING)).not.toBeInTheDocument();
		await expect.element(page.getByText(RECORDED_MATCH)).toBeVisible();
		expect(read).toHaveBeenCalledTimes(2);
		expect(read).toHaveBeenCalledWith('F-MOCK-0001');
		expect(document.title).toBe('Results file · OPEN Pickleball');
	});

	it('says only the uploader can see it on a 404', async () => {
		read.mockRejectedValue(appError(404, 'not_found', 'not_found'));
		await render(ResultsFilePage, { code: 'F-NONE-0000' });
		await expect.element(page.getByText(REPORT_NOT_FOUND)).toBeVisible();
		await expect.element(page.getByRole('link', { name: 'Back to Events' })).toBeVisible();
	});

	it('says two-factor is needed on 403 mfa_required', async () => {
		read.mockRejectedValue(appError(403, 'forbidden', 'mfa_required'));
		await render(ResultsFilePage, { code: 'F-MOCK-0001' });
		await expect.element(page.getByText(UPLOAD_NEEDS_TWO_FACTOR)).toBeVisible();
	});

	it('offers Try again on another failure', async () => {
		read.mockRejectedValueOnce(appError(500, 'server', 'error'));
		read.mockResolvedValueOnce(sampleResultsFile());
		await render(ResultsFilePage, { code: 'F-MOCK-0001' });
		await expect.element(page.getByText(REPORT_ERROR)).toBeVisible();
		await page.getByRole('button', { name: 'Try again' }).click();
		await expect.element(page.getByRole('table')).toBeVisible();
	});

	it('drops a late answer after sign-out: no report and no further read', async () => {
		let answer: (file: ResultsFile) => void = () => undefined;
		read.mockImplementation(() => new Promise((resolve) => (answer = resolve)));
		await render(ResultsFilePage, { code: 'F-MOCK-0001' });
		await vi.waitFor(() => expect(read).toHaveBeenCalledOnce());
		session.apply({ status: 'signed_out' });
		answer(sampleResultsFile());
		await new Promise((resolve) => setTimeout(resolve, 1500));
		await expect.element(page.getByRole('table')).not.toBeInTheDocument();
		await expect.element(page.getByText(CHECKING)).not.toBeInTheDocument();
		expect(read).toHaveBeenCalledOnce();
	});

	it('drops a late answer after another account signed in, and clears the report', async () => {
		let answer: (file: ResultsFile) => void = () => undefined;
		read
			.mockResolvedValueOnce(pendingFile({ rows: sampleResultsFile().rows, recorded: 1 }))
			.mockImplementation(() => new Promise((resolve) => (answer = resolve)));
		await render(ResultsFilePage, { code: 'F-MOCK-0001' });
		await expect.element(page.getByText(CHECKING)).toBeVisible();
		await vi.waitFor(() => expect(read).toHaveBeenCalledTimes(2), { timeout: 3000 });
		session.apply({ status: 'signed_in', email: 'someone-else@example.com' });
		answer(sampleResultsFile());
		await new Promise((resolve) => setTimeout(resolve, 1500));
		await expect.element(page.getByRole('table')).not.toBeInTheDocument();
		await expect.element(page.getByText(CHECKING)).not.toBeInTheDocument();
		expect(read).toHaveBeenCalledTimes(2);
	});

	it('stops reading when the page goes away', async () => {
		read.mockResolvedValue(pendingFile());
		const screen = await render(ResultsFilePage, { code: 'F-MOCK-0001' });
		await vi.waitFor(() => expect(read).toHaveBeenCalledOnce());
		await screen.unmount();
		await new Promise((resolve) => setTimeout(resolve, 1500));
		expect(read).toHaveBeenCalledOnce();
	});
});
