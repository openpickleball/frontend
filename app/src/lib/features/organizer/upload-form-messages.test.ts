/**
 * What the upload form says after a press that sent nothing: the messages from before stay after a
 * cancelled prompt, and a recording that never left is not one that may have arrived.
 */
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { AppError } from '#lib/api/index.js';
import { ReauthCancelled, session } from '#lib/features/auth/index.js';
import { FILE_ERRORS, NETWORK_PROBLEM } from './copy.js';
import { csvOf, line, previewOf } from './review-testing.js';
import * as services from './services.js';
import { UploadForm } from './upload-form.svelte.js';

vi.mock('./services.js', async (importOriginal) => ({
	...(await importOriginal<typeof import('./services.js')>()),
	createResultsFile: vi.fn(),
	previewResultsFile: vi.fn()
}));
const create = vi.mocked(services.createResultsFile);
const preview = vi.mocked(services.previewResultsFile);
const error = (code: string, kind: 'network' | 'server', message = 'x') =>
	new AppError({ kind, status: null, code, message, fields: {} });
const file = () => new File([csvOf(line())], 'results.csv');

beforeEach(() => {
	vi.resetAllMocks();
	session.apply({ status: 'signed_in', email: 'manager@example.com' });
	session.mfaEnrolled = true;
});
afterEach(() => session.reset());

/** A form whose check said that the header is wrong, with the next prompt cancelled. */
async function refusedFile() {
	const form = new UploadForm('E-SEED-0002');
	form.file = file();
	preview.mockResolvedValueOnce({ ...previewOf(), error: 'bad_header' });
	preview.mockRejectedValueOnce(new ReauthCancelled());
	await form.check();
	expect(form.errors).toEqual({ file: FILE_ERRORS.bad_header });
	return form;
}

it("keeps the file's error after a cancelled check", async () => {
	const form = await refusedFile();
	expect(await form.check()).toEqual({ kind: 'cancelled' });
	expect(form.errors).toEqual({ file: FILE_ERRORS.bad_header });
});

it("keeps the form's message after a cancelled check", async () => {
	const form = new UploadForm('E-SEED-0002');
	form.file = file();
	preview.mockRejectedValueOnce(error('network_error', 'network'));
	preview.mockRejectedValueOnce(new ReauthCancelled());
	await form.check();
	await form.check();
	expect(form.formError?.message).toBe(NETWORK_PROBLEM);
});

it.each([
	['another file', (form: UploadForm) => (form.file = file())],
	['another game target', (form: UploadForm) => (form.gameTarget = 21)],
	['another win by', (form: UploadForm) => (form.winBy = 1)],
	['another score cap', (form: UploadForm) => (form.scoreCap = '15')],
	['another location', (form: UploadForm) => (form.location = 'Made-up Courts')]
])('does not bring back a message about what was there before %s', async (_, change) => {
	const form = await refusedFile();
	change(form);
	expect(await form.check()).toEqual({ kind: 'cancelled' });
	expect(form.errors).toEqual({});
	expect(form.formError).toBeNull();
});

it('gives the reason of a recording that was refused before the prompt could open', async () => {
	const form = new UploadForm('E-SEED-0002');
	form.file = file();
	preview.mockResolvedValue(previewOf({}));
	create.mockRejectedValue(error('two_factor_unread', 'server', 'No settings.'));
	await form.check();
	expect(await form.record()).toEqual({ kind: 'failed' });
	expect(form.formError?.message).toBe('No settings.');
	expect(form.unsure).toBe(false);
});
