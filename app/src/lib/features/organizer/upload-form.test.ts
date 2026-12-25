/**
 * The upload form's state: the client checks (a convenience, the backend checks again), the check
 * by the backend, the review and the recording, what each sends, and the copy for each refusal. The
 * services are stubbed.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppError } from '#lib/api/index.js';
import type { ResultsFile, ResultsPreview } from '#lib/domain/index.js';
import { ReauthCancelled, session } from '#lib/features/auth/index.js';
import {
	CHOOSE_FILE,
	FILE_ERRORS,
	FILE_TOO_LARGE,
	NETWORK_PROBLEM,
	TOO_MANY_ROWS,
	UPLOAD_ACCEPTED_UNREADABLE,
	UPLOAD_GONE,
	UPLOAD_NEEDS_TWO_FACTOR
} from './copy.js';
import { CHANGES_CLOSED } from './event-match-copy.js';
import { CHANGED_WHILE_CHECKING, MAYBE_RECORDED } from './review-copy.js';
import { previewOf } from './review-testing.js';
import * as services from './services.js';
import { UploadForm } from './upload-form.svelte.js';

vi.mock('./services.js', async (importOriginal) => ({
	...(await importOriginal<typeof import('./services.js')>()),
	createResultsFile: vi.fn(),
	previewResultsFile: vi.fn()
}));
const create = vi.mocked(services.createResultsFile);
const preview = vi.mocked(services.previewResultsFile);

const HEADER = 'matchType,scoreType,event,date';
const csv = (rows: number) =>
	new File(
		[[HEADER, ...Array.from({ length: rows }, () => 'S,RALLY,,2026-10-10')].join('\n')],
		'r.csv',
		{
			type: 'text/csv'
		}
	);

const pending: ResultsFile = {
	code: 'F-MOCK-0001',
	event: 'E-SEED-0002',
	status: 'pending',
	error: null,
	recorded: 0,
	duplicates: 0,
	failed: 0,
	gameTarget: 11,
	winBy: 2,
	scoreCap: null,
	location: '',
	createdAt: '2026-11-28T10:00:00Z',
	processedAt: null,
	rows: []
};

const appError = (fields: Partial<ConstructorParameters<typeof AppError>[0]>) =>
	new AppError({
		kind: 'server',
		status: 500,
		code: 'error',
		message: 'Something went wrong on our side.',
		fields: {},
		...fields
	});

function filled(): UploadForm {
	const form = new UploadForm('E-SEED-0002');
	form.file = csv(2);
	return form;
}

beforeEach(() => {
	vi.resetAllMocks();
	session.apply({ status: 'signed_in', email: 'manager@example.com' });
	session.mfaEnrolled = true;
});
afterEach(() => session.reset());

describe('UploadForm defaults', () => {
	it('starts with no file, game target 11, no location and the box not ticked', () => {
		const form = new UploadForm('E-SEED-0002');
		expect(form.file).toBeNull();
		expect(form.gameTarget).toBe(11);
		expect(form.location).toBe('');
	});
});

describe('UploadForm client checks', () => {
	it('asks for a file, and sends nothing', async () => {
		const form = new UploadForm('E-SEED-0002');
		expect(await form.check()).toEqual({ kind: 'invalid' });
		expect(form.errors).toEqual({ file: CHOOSE_FILE });
		expect(preview).not.toHaveBeenCalled();
	});

	it('refuses a file over 1 MiB', async () => {
		const form = filled();
		form.file = new File([new Uint8Array(1_048_577)], 'big.csv');
		expect(await form.check()).toEqual({ kind: 'invalid' });
		expect(form.errors).toEqual({ file: FILE_TOO_LARGE });
		expect(preview).not.toHaveBeenCalled();
	});

	it('takes 1000 rows, and a file of exactly 1 MiB', async () => {
		preview.mockResolvedValue(previewOf());
		const form = filled();
		form.file = csv(1000);
		expect((await form.check()).kind).toBe('review');
		form.cancel();
		form.file = new File([`${HEADER}\n${' '.repeat(1_048_576 - HEADER.length - 1)}`], 'r.csv');
		expect(form.file.size).toBe(1_048_576);
		expect((await form.check()).kind).toBe('review');
	});

	it('refuses more than 1000 match rows', async () => {
		const form = filled();
		form.file = csv(1001);
		expect(await form.check()).toEqual({ kind: 'invalid' });
		expect(form.errors).toEqual({ file: TOO_MANY_ROWS });
		expect(preview).not.toHaveBeenCalled();
	});

	it('keeps none of the file text in its state', async () => {
		preview.mockResolvedValue(previewOf());
		const form = filled();
		form.file = new File([`${HEADER}\nS,RALLY,,2026-10-10,Pat Example`], 'r.csv');
		await form.check();
		const shown = JSON.stringify([form.errors, form.formError, form.location]);
		expect(shown).not.toContain('Pat Example');
	});
});

describe('UploadForm check', () => {
	it('sends the file and the options to the preview, and opens the review', async () => {
		const answer = previewOf({}, { result: 'failed' });
		preview.mockResolvedValue(answer);
		const form = filled();
		form.gameTarget = 15;
		form.location = '  Made-up Courts  ';
		expect(await form.check()).toEqual({ kind: 'review' });
		expect(preview).toHaveBeenCalledOnce();
		const [event, sent] = preview.mock.calls[0];
		expect(event).toBe('E-SEED-0002');
		expect(sent).toMatchObject({ gameTarget: 15, location: 'Made-up Courts' });
		expect(sent.file).toMatchObject({ name: 'r.csv', type: 'text/csv' });
		expect(await sent.file.text()).toBe(await form.file!.text());
		expect(form.review).toMatchObject({ preview: answer, rows: { matched: true } });
		expect(create).not.toHaveBeenCalled();
	});

	it('keeps a file that would fail as a whole on the form, with its reason on the file', async () => {
		preview.mockResolvedValue({ ...previewOf(), error: 'bad_header' });
		const form = filled();
		expect(await form.check()).toEqual({ kind: 'failed' });
		expect(form.errors).toEqual({ file: FILE_ERRORS.bad_header });
		expect(form.review).toBeNull();
	});

	it('sends a file that is not UTF-8, which the backend words', async () => {
		preview.mockResolvedValue({ ...previewOf(), error: 'not_utf8' });
		const form = filled();
		form.file = new File([new Uint8Array([0xff, 0xfe, 0x41])], 'r.csv');
		expect(await form.check()).toEqual({ kind: 'failed' });
		expect(form.errors).toEqual({ file: FILE_ERRORS.not_utf8 });
	});

	it('reads two byte order marks as the backend does, so no wrong row shows', async () => {
		preview.mockResolvedValue(previewOf({ row: 3 }));
		const form = filled();
		form.file = new File([`\uFEFF\uFEFF\n${HEADER}\nS`], 'r.csv');
		await form.check();
		// The first line holds a mark, so it isn't blank: the header is the next row.
		expect(form.review?.rows.matched).toBe(false);
	});

	it('is busy while the check is out, and a second press sends nothing', async () => {
		let answer: (found: ResultsPreview) => void = () => undefined;
		preview.mockImplementation(() => new Promise((resolve) => (answer = resolve)));
		const form = filled();
		const first = form.check();
		await vi.waitFor(() => expect(preview).toHaveBeenCalledOnce());
		expect(form.checking).toBe(true);
		expect(await form.check()).toEqual({ kind: 'busy' });
		answer(previewOf());
		await first;
		expect(form.checking).toBe(false);
		expect(preview).toHaveBeenCalledOnce();
	});

	it('keeps the form as it was on Cancel, with no error', async () => {
		preview.mockRejectedValue(new ReauthCancelled());
		const form = filled();
		form.location = 'Made-up Courts';
		expect(await form.check()).toEqual({ kind: 'cancelled' });
		expect(form.errors).toEqual({});
		expect(form.formError).toBeNull();
		expect(form.location).toBe('Made-up Courts');
	});

	it('puts the 413 on the file, with the size copy', async () => {
		preview.mockRejectedValue(appError({ kind: 'server', status: 413, code: 'too_large' }));
		const form = filled();
		expect((await form.check()).kind).toBe('failed');
		expect(form.errors).toEqual({ file: FILE_TOO_LARGE });
	});

	it('puts 422 field errors on their fields, with or without the form prefix', async () => {
		preview.mockRejectedValue(
			appError({
				kind: 'validation',
				status: 422,
				code: 'validation_error',
				fields: {
					game_target: ['Input should be 11, 15 or 21'],
					'form.location': ['Too long.'],
					'file.file': ['Field required']
				}
			})
		);
		const form = filled();
		await form.check();
		expect(form.errors).toEqual({
			game_target: 'Input should be 11, 15 or 21',
			location: 'Too long.',
			file: 'Field required'
		});
		expect(form.formError).toBeNull();
	});

	it('shows a 422 for another field at the form level', async () => {
		preview.mockRejectedValue(
			appError({
				kind: 'validation',
				status: 422,
				code: 'validation_error',
				fields: { 'form.other': ['Not this one.'] }
			})
		);
		const form = filled();
		await form.check();
		expect(form.formError?.message).toBe('Not this one.');
	});

	it('says the Event is gone on a 404', async () => {
		preview.mockRejectedValue(appError({ kind: 'not_found', status: 404, code: 'not_found' }));
		const form = filled();
		expect(await form.check()).toEqual({ kind: 'failed' });
		expect(form.formError).toEqual({ message: UPLOAD_GONE, twoFactorLink: false });
	});

	it('says two-factor is needed on 403 mfa_required, linking setup unless it is on', async () => {
		preview.mockRejectedValue(appError({ kind: 'forbidden', status: 403, code: 'mfa_required' }));
		session.mfaEnrolled = null;
		const form = filled();
		await form.check();
		expect(form.formError).toEqual({ message: UPLOAD_NEEDS_TWO_FACTOR, twoFactorLink: true });
		session.mfaEnrolled = true;
		await form.check();
		expect(form.formError).toEqual({ message: UPLOAD_NEEDS_TWO_FACTOR, twoFactorLink: false });
	});

	it('asks to check the connection on a network failure, keeping the values', async () => {
		preview.mockRejectedValue(appError({ kind: 'network', status: null, code: 'network' }));
		const form = filled();
		form.location = 'Made-up Courts';
		await form.check();
		expect(form.formError).toEqual({ message: NETWORK_PROBLEM, twoFactorLink: false });
		expect(form.location).toBe('Made-up Courts');
		expect(form.file).not.toBeNull();
	});

	it('drops an answer for an account that is gone, changing nothing', async () => {
		preview.mockRejectedValue(new services.AccountChanged());
		const form = filled();
		expect(await form.check()).toEqual({ kind: 'dropped' });
		expect(form.errors).toEqual({});
		expect(form.formError).toBeNull();
	});

	it('clears earlier errors on the next check', async () => {
		preview.mockRejectedValueOnce(appError({ kind: 'network', status: null, code: 'network' }));
		preview.mockResolvedValueOnce(previewOf());
		const form = filled();
		await form.check();
		await form.check();
		expect(form.formError).toBeNull();
	});
});

describe('UploadForm when something changes while the check is out', () => {
	const change: [string, (form: UploadForm) => void][] = [
		['the file', (form) => (form.file = csv(2))],
		['the game target', (form) => (form.gameTarget = 21)],
		['the win by', (form) => (form.winBy = 1)],
		['the score cap', (form) => (form.scoreCap = '15')],
		['the location', (form) => (form.location = 'Other Courts')]
	];

	it.each(change)('drops the answer when %s changed, and says so', async (_, edit) => {
		let answer: (found: ResultsPreview) => void = () => undefined;
		preview.mockImplementation(() => new Promise((resolve) => (answer = resolve)));
		const form = filled();
		const check = form.check();
		await vi.waitFor(() => expect(preview).toHaveBeenCalledOnce());
		edit(form);
		answer(previewOf({}, {}));
		expect(await check).toEqual({ kind: 'changed' });
		expect(form.review).toBeNull();
		expect(form.formError?.message).toBe(CHANGED_WHILE_CHECKING);
	});

	it.each([
		['a file error', () => Promise.resolve({ ...previewOf(), error: 'bad_header' })],
		['a refusal of the file', () => Promise.reject(appError({ status: 413 }))],
		[
			'a refusal of an option',
			() => Promise.reject(appError({ status: 422, fields: { location: ['Too long.'] } }))
		]
	])('puts %s of the file before on nothing', async (_, answer) => {
		const form = filled();
		preview.mockImplementation(async () => {
			form.file = csv(1);
			return answer();
		});
		expect(await form.check()).toEqual({ kind: 'changed' });
		expect(form.errors).toEqual({});
		expect(form.formError?.message).toBe(CHANGED_WHILE_CHECKING);
	});

	it('does not mind spaces around the same location', async () => {
		const form = filled();
		form.location = 'Courts';
		preview.mockImplementation(async () => {
			form.location = 'Courts ';
			return previewOf({}, {});
		});
		expect(await form.check()).toEqual({ kind: 'review' });
	});
});

/** A form whose review is open. */
async function reviewed(...rows: Parameters<typeof previewOf>): Promise<UploadForm> {
	preview.mockResolvedValue(previewOf(...rows));
	const form = filled();
	form.location = 'Made-up Courts';
	expect(await form.check()).toEqual({ kind: 'review' });
	return form;
}

describe('UploadForm record', () => {
	it('sends the bytes and options that were reviewed, whatever changed since', async () => {
		create.mockResolvedValue(pending);
		let original = 'reviewed';
		const file = csv(2);
		const read = file.arrayBuffer.bind(file);
		// A file on disk that another program writes to after the check.
		Object.defineProperty(file, 'arrayBuffer', {
			value: async () => (original === 'reviewed' ? read() : new ArrayBuffer(3))
		});
		preview.mockResolvedValue(previewOf({}, {}));
		const form = new UploadForm('E-SEED-0002');
		form.file = file;
		form.location = 'Made-up Courts';
		await form.check();
		original = 'changed';
		form.file = csv(1);
		form.gameTarget = 21;
		form.location = 'Other Courts';

		expect(await form.record()).toEqual({ kind: 'uploaded', file: pending });
		const [event, sent] = create.mock.calls[0];
		const [, previewed] = preview.mock.calls[0];
		expect(event).toBe('E-SEED-0002');
		expect(sent).toMatchObject({ gameTarget: 11, location: 'Made-up Courts' });
		expect(new Uint8Array(await sent.file.arrayBuffer())).toEqual(
			new Uint8Array(await previewed.file.arrayBuffer())
		);
		expect(await sent.file.text()).toBe(await csv(2).text());
		expect(sent.file.name).toBe('r.csv');
		expect(Object.isFrozen(sent)).toBe(true);
	});

	it('sends nothing with no review', async () => {
		expect(await filled().record()).toEqual({ kind: 'busy' });
		expect(create).not.toHaveBeenCalled();
	});

	it('does nothing on a second press, or on Cancel, while the recording is out', async () => {
		let answer: (file: ResultsFile) => void = () => undefined;
		create.mockImplementation(() => new Promise((resolve) => (answer = resolve)));
		const form = await reviewed({}, {});
		const first = form.record();
		await vi.waitFor(() => expect(create).toHaveBeenCalledOnce());
		expect(form.recording).toBe(true);
		expect(await form.record()).toEqual({ kind: 'busy' });
		expect(form.cancel()).toBe(false);
		expect(form.review).not.toBeNull();
		answer(pending);
		await first;
		expect(form.recording).toBe(false);
		expect(create).toHaveBeenCalledOnce();
	});

	it.each([
		['the two-factor prompt is cancelled', new ReauthCancelled(), 'cancelled'],
		['another account signed in', new services.AccountChanged(), 'dropped']
	])('keeps the review as it was when %s', async (_, error, kind) => {
		create.mockRejectedValue(error);
		const form = await reviewed({}, {});
		const before = form.review;
		expect(await form.record()).toEqual({ kind });
		expect(form.review).toBe(before);
		expect(form.formError).toBeNull();
	});

	it.each([
		['no connection', appError({ kind: 'network', status: null, code: 'network' })],
		['a server error', appError({ status: 502 })],
		['something else', new TypeError('x')]
	])("says that it can't tell after %s, and keeps the review", async (_, error) => {
		create.mockRejectedValue(error);
		const form = await reviewed({}, {});
		expect(await form.record()).toEqual({ kind: 'failed' });
		expect(form.formError).toEqual({ message: MAYBE_RECORDED, twoFactorLink: false });
		expect(form.review).not.toBeNull();
	});

	it.each([
		['413', appError({ status: 413, code: 'too_large' }), FILE_TOO_LARGE],
		['404', appError({ kind: 'not_found', status: 404 }), UPLOAD_GONE],
		[
			'422',
			appError({ kind: 'validation', status: 422, fields: { 'form.location': ['Too long.'] } }),
			'Too long.'
		],
		[
			'429',
			appError({ kind: 'throttled', status: 429, message: 'Wait a minute.' }),
			'Wait a minute.'
		]
	])('has no field in the review, so a %s is a message', async (_, error, message) => {
		create.mockRejectedValue(error);
		const form = await reviewed({}, {});
		expect(await form.record()).toEqual({ kind: 'failed' });
		expect(form.formError?.message).toBe(message);
		expect(form.review).not.toBeNull();
	});

	it('takes no more once the Event is closed', async () => {
		create.mockRejectedValue(
			appError({ kind: 'conflict', status: 409, code: 'change_window_closed' })
		);
		const form = await reviewed({}, {});
		await form.record();
		expect(form.formError?.message).toBe(CHANGES_CLOSED);
		expect(form.windowClosed).toBe(true);
		expect(await form.record()).toEqual({ kind: 'busy' });
		expect(create).toHaveBeenCalledOnce();
	});

	it('goes to the report by its code, or sends nothing more, when the answer was not readable', async () => {
		create.mockRejectedValueOnce(new services.UploadAccepted('F-RAW-0001'));
		expect(await (await reviewed({}, {})).record()).toEqual({
			kind: 'accepted',
			code: 'F-RAW-0001'
		});
		create.mockRejectedValueOnce(new services.UploadAccepted(null));
		const form = await reviewed({}, {});
		expect(await form.record()).toEqual({ kind: 'failed' });
		expect(form.formError?.message).toBe(UPLOAD_ACCEPTED_UNREADABLE);
		expect(await form.record()).toEqual({ kind: 'busy' });
	});

	it('clears an earlier problem on the next press', async () => {
		create.mockRejectedValueOnce(appError({ kind: 'throttled', status: 429 }));
		create.mockResolvedValueOnce(pending);
		const form = await reviewed({}, {});
		await form.record();
		expect((await form.record()).kind).toBe('uploaded');
		expect(form.formError).toBeNull();
	});
});

describe('UploadForm cancel', () => {
	it('sends nothing, forgets the file and keeps the options', async () => {
		create.mockRejectedValue(appError({ status: 502 }));
		const form = await reviewed({}, {});
		form.gameTarget = 15;
		await form.record();
		expect(form.cancel()).toBe(true);
		expect(create).toHaveBeenCalledOnce();
		expect(form).toMatchObject({
			review: null,
			file: null,
			formError: null,
			gameTarget: 15,
			location: 'Made-up Courts'
		});
	});
});

describe('UploadForm after its page has gone', () => {
	it('opens no review for a check that answers late', async () => {
		let answer: (found: ResultsPreview) => void = () => undefined;
		preview.mockImplementation(() => new Promise((resolve) => (answer = resolve)));
		const form = filled();
		const check = form.check();
		await vi.waitFor(() => expect(preview).toHaveBeenCalledOnce());
		form.leave();
		answer(previewOf({}, {}));
		expect(await check).toEqual({ kind: 'dropped' });
		expect(form.review).toBeNull();
		expect(form.formError).toBeNull();
	});

	it('forgets the review and the file, and a recording that answers late changes nothing', async () => {
		create.mockImplementation(async () => {
			form.leave();
			throw appError({ status: 502 });
		});
		const form = await reviewed({}, {});
		expect(await form.record()).toEqual({ kind: 'dropped' });
		expect(form).toMatchObject({ review: null, file: null, formError: null });
	});
});
