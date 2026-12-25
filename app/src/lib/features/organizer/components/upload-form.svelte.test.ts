import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page, userEvent } from 'vitest/browser';
import { goto } from '$app/navigation';
import { AppError } from '#lib/api/index.js';
import { ReauthCancelled, session } from '#lib/features/auth/index.js';
import {
	CHOOSE_FILE,
	CSV_FORMAT_URL,
	CSV_TEMPLATE_URL,
	FILE_TOO_LARGE,
	NETWORK_PROBLEM,
	SAME_DAY_NOTES,
	UPLOAD_GONE,
	UPLOAD_NOTES
} from '../copy.js';
import { CHECK_FIRST } from '../review-copy.js';
import { previewOf } from '../review-testing.js';
import * as services from '../services.js';
import { EVENT, pendingFile } from '../testing.js';
import UploadFormView from './upload-form.svelte';

vi.mock('../services.js', async (importOriginal) => ({
	...(await importOriginal<typeof import('../services.js')>()),
	createResultsFile: vi.fn(),
	previewResultsFile: vi.fn()
}));
vi.mock('$app/navigation', () => ({ goto: vi.fn(async () => {}), afterNavigate: vi.fn() }));
const create = vi.mocked(services.createResultsFile);
const preview = vi.mocked(services.previewResultsFile);

const HEADER = 'matchType,scoreType,event,date';
const csv = new File([`${HEADER}\nS,RALLY,,2026-10-10`], 'results.csv', { type: 'text/csv' });

const fileInput = () => page.getByLabelText('CSV file');
const submit = () => page.getByRole('button', { name: 'Check the file' });
const record = () => page.getByRole('button', { name: 'Record 1 match' });

async function fill() {
	await fileInput().upload(csv);
}

const appError = (fields: Partial<ConstructorParameters<typeof AppError>[0]>) =>
	new AppError({ kind: 'server', status: 500, code: 'error', message: 'x', fields: {}, ...fields });

beforeEach(() => {
	vi.resetAllMocks();
	session.apply({ status: 'signed_in', email: 'manager@example.com' });
	session.mfaEnrolled = true;
});
afterEach(() => session.reset());

describe('UploadFormView before the upload', () => {
	it('says that a check comes before anything is recorded', async () => {
		await render(UploadFormView, { event: EVENT });
		await expect.element(page.getByText(CHECK_FIRST)).toBeVisible();
	});

	it('says what a row already recorded shows as in a fixed file', async () => {
		await render(UploadFormView, { event: EVENT });
		const note =
			'So you can upload a fixed file again: the rows already recorded show as duplicates, or as too old after 30 days.';
		await expect.element(page.getByText(note, { exact: true })).toBeVisible();
	});

	it('explains two matches of the same teams on one day', async () => {
		await render(UploadFormView, { event: EVENT });
		const summary = page.getByText('Two matches of the same teams on one day');
		await expect.element(summary).toBeVisible();
		await expect.element(page.getByText(SAME_DAY_NOTES[0])).not.toBeVisible();
		await summary.click();
		for (const note of SAME_DAY_NOTES) await expect.element(page.getByText(note)).toBeVisible();
	});

	it('says what is recorded and links the format and template, in new tabs', async () => {
		await render(UploadFormView, { event: EVENT });
		for (const note of UPLOAD_NOTES) await expect.element(page.getByText(note)).toBeVisible();
		await expect.element(page.getByText('Every player needs an OPEN player ID.')).toBeVisible();
		const format = page.getByRole('link', { name: /CSV format.*opens in a new tab/ });
		await expect.element(format).toHaveAttribute('href', CSV_FORMAT_URL);
		await expect.element(format).toHaveAttribute('target', '_blank');
		await expect.element(format).toHaveAttribute('rel', 'noopener');
		const template = page.getByRole('link', { name: /template.*opens in a new tab/ });
		await expect.element(template).toHaveAttribute('href', CSV_TEMPLATE_URL);
		// The notes come before the file field.
		const notes = page.getByText(UPLOAD_NOTES[0]).element();
		const field = fileInput().element();
		expect(notes.compareDocumentPosition(field) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
	});

	it('has a native CSV file input, the game targets with 11 chosen and a location, and no age box', async () => {
		await render(UploadFormView, { event: EVENT });
		await expect.element(fileInput()).toHaveAttribute('type', 'file');
		await expect.element(fileInput()).toHaveAttribute('accept', '.csv,text/csv');
		await expect.element(fileInput()).toHaveAttribute('required');
		const group = page.getByRole('group', { name: 'Game target' });
		for (const target of ['11', '15', '21']) {
			await expect.element(group.getByRole('radio', { name: target })).toBeVisible();
		}
		await expect.element(group.getByRole('radio', { name: '11' })).toBeChecked();
		await expect.element(page.getByLabelText('Location (optional)')).toHaveValue('');
		await expect.element(page.getByRole('checkbox')).not.toBeInTheDocument();
	});
});

describe('UploadFormView checks', () => {
	it('shows the client errors, sends nothing, and moves focus to the first', async () => {
		await render(UploadFormView, { event: EVENT });
		await submit().click();
		await expect.element(page.getByText(CHOOSE_FILE)).toBeVisible();
		await expect.element(fileInput()).toHaveFocus();
		await expect.element(fileInput()).toHaveAttribute('aria-invalid', 'true');
		expect(preview).not.toHaveBeenCalled();
	});

	it('refuses a file over 1 MiB before sending', async () => {
		await render(UploadFormView, { event: EVENT });
		await fileInput().upload(new File([new Uint8Array(1_048_577)], 'big.csv'));
		await submit().click();
		await expect.element(page.getByText(FILE_TOO_LARGE)).toBeVisible();
		expect(preview).not.toHaveBeenCalled();
	});
});

describe('UploadFormView upload', () => {
	it('checks the file, then records it and goes to the report', async () => {
		preview.mockResolvedValue(previewOf({}));
		create.mockResolvedValue(pendingFile());
		await render(UploadFormView, { event: EVENT });
		await fill();
		await page.getByRole('radio', { name: '21' }).click();
		await page.getByLabelText('Location (optional)').fill('Made-up Courts');
		await submit().click();
		await record().click();
		await vi.waitFor(() =>
			expect(goto).toHaveBeenCalledWith('/organizer/results-files/F-MOCK-0001')
		);
		for (const call of [preview, create]) {
			expect(call).toHaveBeenCalledExactlyOnceWith(
				EVENT.code,
				expect.objectContaining({ gameTarget: 21, location: 'Made-up Courts' }),
				{}
			);
			expect(call.mock.calls[0][1]).not.toHaveProperty('players13OrOlder');
		}
	});

	it('is busy while the check is out, and a second click sends nothing', async () => {
		let answer: (value: ReturnType<typeof previewOf>) => void = () => undefined;
		preview.mockImplementation(() => new Promise((resolve) => (answer = resolve)));
		await render(UploadFormView, { event: EVENT });
		await fill();
		await submit().click();
		await expect.element(submit()).toHaveAttribute('aria-disabled', 'true');
		await submit().click({ force: true });
		expect(preview).toHaveBeenCalledOnce();
		answer(previewOf({}));
		await expect.element(record()).toBeVisible();
		expect(goto).not.toHaveBeenCalled();
	});

	it('keeps the form as it was on Cancel, with no error', async () => {
		preview.mockRejectedValue(new ReauthCancelled());
		await render(UploadFormView, { event: EVENT });
		await fill();
		await page.getByLabelText('Location (optional)').fill('Made-up Courts');
		await submit().click();
		await vi.waitFor(() => expect(preview).toHaveBeenCalledOnce());
		await expect.element(page.getByRole('alert')).not.toBeInTheDocument();
		await expect.element(page.getByLabelText('Location (optional)')).toHaveValue('Made-up Courts');
		expect(goto).not.toHaveBeenCalled();
	});

	it('shows the 413 on the file', async () => {
		preview.mockRejectedValue(appError({ status: 413, code: 'too_large' }));
		await render(UploadFormView, { event: EVENT });
		await fill();
		await submit().click();
		await expect.element(page.getByText(FILE_TOO_LARGE)).toBeVisible();
		await expect.element(fileInput()).toHaveFocus();
	});

	it('shows 422 field errors on their fields', async () => {
		preview.mockRejectedValue(
			appError({
				kind: 'validation',
				status: 422,
				code: 'validation_error',
				fields: { 'form.location': ['Ensure this value has at most 200 characters.'] }
			})
		);
		await render(UploadFormView, { event: EVENT });
		await fill();
		await submit().click();
		await expect
			.element(page.getByText('Ensure this value has at most 200 characters.'))
			.toBeVisible();
		await expect.element(page.getByLabelText('Location (optional)')).toHaveFocus();
	});

	it('says the Event is gone on a 404', async () => {
		preview.mockRejectedValue(appError({ kind: 'not_found', status: 404, code: 'not_found' }));
		await render(UploadFormView, { event: EVENT });
		await fill();
		await submit().click();
		await expect.element(page.getByRole('alert')).toHaveTextContent(UPLOAD_GONE);
	});

	it('links two-factor setup on 403 mfa_required when it is not on', async () => {
		session.mfaEnrolled = null;
		preview.mockRejectedValue(appError({ kind: 'forbidden', status: 403, code: 'mfa_required' }));
		await render(UploadFormView, { event: EVENT });
		await fill();
		await submit().click();
		await expect
			.element(page.getByRole('link', { name: 'Set up two-factor' }))
			.toHaveAttribute('href', '/profile/two-factor');
	});

	it('asks to check the connection on a network failure, keeping the values', async () => {
		preview.mockRejectedValue(appError({ kind: 'network', status: null, code: 'network' }));
		await render(UploadFormView, { event: EVENT });
		await fill();
		await submit().click();
		await expect.element(page.getByRole('alert')).toHaveTextContent(NETWORK_PROBLEM);
		await expect.element(page.getByLabelText('Location (optional)')).toBeVisible();
	});

	it('changes nothing and goes nowhere when the account changed meanwhile', async () => {
		preview.mockRejectedValue(new services.AccountChanged());
		await render(UploadFormView, { event: EVENT });
		await fill();
		await submit().click();
		await vi.waitFor(() => expect(preview).toHaveBeenCalledOnce());
		await expect.element(page.getByRole('alert')).not.toBeInTheDocument();
		expect(goto).not.toHaveBeenCalled();
	});
});

describe('UploadFormView by keyboard', () => {
	it('reaches every control and picks a target without a pointer', async () => {
		preview.mockResolvedValue(previewOf({}));
		await render(UploadFormView, { event: EVENT });
		await fileInput().upload(csv);
		(fileInput().element() as HTMLElement).focus();
		await userEvent.tab();
		await expect.element(page.getByRole('radio', { name: '11' })).toHaveFocus();
		await userEvent.keyboard('{ArrowRight}');
		await expect.element(page.getByRole('radio', { name: '15' })).toBeChecked();
		await userEvent.tab();
		expect(document.activeElement?.textContent.trim()).toBe('Win by and score cap');
		await userEvent.tab();
		await expect.element(page.getByLabelText('Location (optional)')).toHaveFocus();
		await userEvent.tab();
		await expect.element(submit()).toHaveFocus();
		await userEvent.keyboard('{Enter}');
		await vi.waitFor(() => expect(preview).toHaveBeenCalledOnce());
		expect(preview.mock.calls[0][1]).toMatchObject({ gameTarget: 15 });
	});
});
