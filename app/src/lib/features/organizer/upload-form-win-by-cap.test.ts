/**
 * The win-by margin and the score cap in the results upload's state (frontend#956): what is checked
 * here, what both presses send, and when a message about either goes. The services are stubbed.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppError } from '#lib/api/index.js';
import { ReauthCancelled, session } from '#lib/features/auth/index.js';
import { CHOOSE_FILE, FILE_TOO_LARGE } from './copy.js';
import { csvOf, line, previewOf } from './review-testing.js';
import * as services from './services.js';
import { pendingFile } from './testing.js';
import { UploadForm } from './upload-form.svelte.js';

vi.mock('./services.js', async (importOriginal) => ({
	...(await importOriginal<typeof import('./services.js')>()),
	createResultsFile: vi.fn(),
	previewResultsFile: vi.fn()
}));
const create = vi.mocked(services.createResultsFile);
const preview = vi.mocked(services.previewResultsFile);

const BAD_CAP = 'Enter a score cap above the game target, or none.';
const file = () => new File([csvOf(line())], 'results.csv', { type: 'text/csv' });
const refused = (fields: Record<string, string[]>) =>
	new AppError({ kind: 'validation', status: 422, code: 'validation_error', message: 'x', fields });

function filled(): UploadForm {
	const form = new UploadForm('E-SEED-0002');
	form.file = file();
	return form;
}

beforeEach(() => {
	vi.resetAllMocks();
	session.apply({ status: 'signed_in', email: 'manager@example.com' });
	session.mfaEnrolled = true;
});
afterEach(() => session.reset());

describe('what both presses send', () => {
	it('is win by 2 and no cap for a form nobody changed', async () => {
		preview.mockResolvedValue(previewOf({}));
		await filled().check();
		expect(preview.mock.calls[0][1]).toMatchObject({ winBy: 2, scoreCap: null });
	});

	it('is what was reviewed, whatever the form has by the recording', async () => {
		preview.mockResolvedValue(previewOf({}));
		create.mockResolvedValue(pendingFile());
		const form = filled();
		form.winBy = 1;
		form.scoreCap = ' 15 ';
		expect(await form.check()).toEqual({ kind: 'review' });
		form.winBy = 2;
		form.scoreCap = '21';
		await form.record();
		expect(preview.mock.calls[0][1]).toMatchObject({ winBy: 1, scoreCap: 15 });
		expect(create.mock.calls[0][1]).toMatchObject({ winBy: 1, scoreCap: 15 });
	});

	it('does not mind spaces around the same cap while the check is out', async () => {
		const form = filled();
		form.scoreCap = '15';
		preview.mockImplementation(async () => {
			form.scoreCap = '15 ';
			return previewOf({});
		});
		expect(await form.check()).toEqual({ kind: 'review' });
	});
});

describe('the check of the cap', () => {
	it.each([
		['10', 11],
		['11', 11],
		['15', 21],
		['-5', 11],
		['1.5', 11],
		['x', 11]
	] as const)('refuses "%s" for games to %i, and reads and sends nothing', async (cap, target) => {
		const form = filled();
		const read = vi.spyOn(form.file!, 'arrayBuffer');
		form.gameTarget = target;
		form.scoreCap = cap;
		expect(await form.check()).toEqual({ kind: 'invalid' });
		expect(form.errors).toEqual({ score_cap: BAD_CAP });
		expect(form.scoreCapError).toBe(BAD_CAP);
		expect(read).not.toHaveBeenCalled();
		expect(preview).not.toHaveBeenCalled();
	});

	it.each(['12', ' 15 ', '', '  '])('takes "%s" for games to 11', async (cap) => {
		preview.mockResolvedValue(previewOf({}));
		const form = filled();
		form.scoreCap = cap;
		expect(await form.check()).toEqual({ kind: 'review' });
	});

	it('compares the cap with the target of the press, so also after only the target changed', async () => {
		preview.mockResolvedValue(previewOf({}));
		const form = filled();
		form.scoreCap = '15';
		expect(await form.check()).toEqual({ kind: 'review' });
		form.cancel();
		form.file = file();
		form.gameTarget = 15;
		expect(await form.check()).toEqual({ kind: 'invalid' });
		expect(form.scoreCapError).toBe(BAD_CAP);
		expect(preview).toHaveBeenCalledOnce();
	});

	it.each([
		['no file', null, CHOOSE_FILE],
		['a file that is too large', new File([new Uint8Array(1_048_577)], 'big.csv'), FILE_TOO_LARGE]
	])('shows with the error of %s', async (_, chosen, message) => {
		const form = filled();
		form.file = chosen;
		form.scoreCap = '11';
		expect(await form.check()).toEqual({ kind: 'invalid' });
		expect(form.errors).toEqual({ file: message, score_cap: BAD_CAP });
	});
});

describe('a refusal by the backend', () => {
	it.each(['', 'form.'])('goes on its own field, named with "%s" in front', async (prefix) => {
		const fields = { [`${prefix}win_by`]: ['Not 3.'], [`${prefix}score_cap`]: ['Too low.'] };
		preview.mockRejectedValue(refused(fields));
		const form = filled();
		expect(await form.check()).toEqual({ kind: 'failed' });
		expect([form.winByError, form.scoreCapError]).toEqual(['Not 3.', 'Too low.']);
		expect(form.formError).toBeNull();
	});

	it.each(['win_by', 'score_cap'])('of %s at the recording is a message', async (field) => {
		preview.mockResolvedValue(previewOf({}));
		create.mockRejectedValue(refused({ [`form.${field}`]: ['Not this one.'] }));
		const form = filled();
		await form.check();
		expect(await form.record()).toEqual({ kind: 'failed' });
		expect(form.formError?.message).toBe('Not this one.');
		expect(form.review).not.toBeNull();
	});
});

describe('when a message about a setting goes', () => {
	async function both(): Promise<UploadForm> {
		preview.mockRejectedValueOnce(refused({ win_by: ['Not 3.'], score_cap: ['Too low.'] }));
		const form = filled();
		form.scoreCap = '15';
		await form.check();
		return form;
	}

	it.each([
		['the win by', (form: UploadForm) => (form.winBy = 1), ['', 'Too low.']],
		['the cap', (form: UploadForm) => (form.scoreCap = '16'), ['Not 3.', '']],
		['the game target', (form: UploadForm) => (form.gameTarget = 21), ['Not 3.', '']],
		['the location', (form: UploadForm) => (form.location = 'Courts'), ['Not 3.', 'Too low.']]
	])('after %s changes', async (_, change, left) => {
		const form = await both();
		change(form);
		expect([form.winByError, form.scoreCapError]).toEqual(left);
	});

	it('is not the next press when its prompt is cancelled', async () => {
		const form = await both();
		preview.mockRejectedValueOnce(new ReauthCancelled());
		expect(await form.check()).toEqual({ kind: 'cancelled' });
		expect([form.winByError, form.scoreCapError]).toEqual(['Not 3.', 'Too low.']);
	});
});

it('keeps both settings on Cancel', async () => {
	preview.mockResolvedValue(previewOf({}));
	const form = filled();
	form.winBy = 1;
	form.scoreCap = '15';
	await form.check();
	expect(form.cancel()).toBe(true);
	expect(form).toMatchObject({ winBy: 1, scoreCap: '15', file: null });
});
