/**
 * The upload form's state: the client checks (a convenience, the backend checks again), what
 * it sends, and the copy for each refusal. The services are stubbed.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppError } from '#lib/api/index.js';
import type { ResultsFile } from '#lib/domain/index.js';
import { ReauthCancelled, session } from '#lib/features/auth/index.js';
import {
	CHOOSE_FILE,
	CONFIRM_AGE,
	FILE_TOO_LARGE,
	NETWORK_PROBLEM,
	TOO_MANY_ROWS,
	UPLOAD_GONE,
	UPLOAD_NEEDS_TWO_FACTOR
} from './copy.js';
import * as services from './services.js';
import { UploadForm } from './upload-form.svelte.js';

vi.mock('./services.js', async (importOriginal) => ({
	...(await importOriginal<typeof import('./services.js')>()),
	createResultsFile: vi.fn()
}));
const create = vi.mocked(services.createResultsFile);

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
	form.players13OrOlder = true;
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
		expect(form.players13OrOlder).toBe(false);
	});
});

describe('UploadForm client checks', () => {
	it('asks for a file and the confirmation, and sends nothing', async () => {
		const form = new UploadForm('E-SEED-0002');
		expect(await form.submit()).toEqual({ kind: 'invalid' });
		expect(form.errors).toEqual({ file: CHOOSE_FILE, players_13_or_older: CONFIRM_AGE });
		expect(create).not.toHaveBeenCalled();
	});

	it('refuses a file over 1 MiB', async () => {
		const form = filled();
		form.file = new File([new Uint8Array(1_048_577)], 'big.csv');
		expect(await form.submit()).toEqual({ kind: 'invalid' });
		expect(form.errors).toEqual({ file: FILE_TOO_LARGE });
		expect(create).not.toHaveBeenCalled();
	});

	it('takes 1000 rows, and a file of exactly 1 MiB', async () => {
		create.mockResolvedValue(pending);
		const form = filled();
		form.file = csv(1000);
		expect((await form.submit()).kind).toBe('uploaded');
		form.file = new File([`${HEADER}\n${' '.repeat(1_048_576 - HEADER.length - 1)}`], 'r.csv');
		expect(form.file.size).toBe(1_048_576);
		expect((await form.submit()).kind).toBe('uploaded');
	});

	it('refuses more than 1000 match rows', async () => {
		const form = filled();
		form.file = csv(1001);
		expect(await form.submit()).toEqual({ kind: 'invalid' });
		expect(form.errors).toEqual({ file: TOO_MANY_ROWS });
		expect(create).not.toHaveBeenCalled();
	});

	it('keeps none of the file text in its state', async () => {
		create.mockResolvedValue(pending);
		const form = filled();
		form.file = new File([`${HEADER}\nS,RALLY,,2026-10-10,Pat Example`], 'r.csv');
		await form.submit();
		const shown = JSON.stringify([form.errors, form.formError, form.location]);
		expect(shown).not.toContain('Pat Example');
	});
});

describe('UploadForm submit', () => {
	it('sends the fields and gives back the pending file', async () => {
		create.mockResolvedValue(pending);
		const form = filled();
		form.gameTarget = 15;
		form.location = '  Made-up Courts  ';
		expect(await form.submit()).toEqual({ kind: 'uploaded', file: pending });
		expect(create).toHaveBeenCalledWith(
			'E-SEED-0002',
			{ file: form.file, gameTarget: 15, location: 'Made-up Courts', players13OrOlder: true },
			{}
		);
	});

	it('is busy while sending, and a second submit sends nothing', async () => {
		let answer: (file: ResultsFile) => void = () => undefined;
		create.mockImplementation(() => new Promise((resolve) => (answer = resolve)));
		const form = filled();
		const first = form.submit();
		await vi.waitFor(() => expect(create).toHaveBeenCalledOnce());
		expect(form.submitting).toBe(true);
		expect(await form.submit()).toEqual({ kind: 'busy' });
		answer(pending);
		await first;
		expect(form.submitting).toBe(false);
		expect(create).toHaveBeenCalledOnce();
	});

	it('keeps the form as it was on Cancel, with no error', async () => {
		create.mockRejectedValue(new ReauthCancelled());
		const form = filled();
		form.location = 'Made-up Courts';
		expect(await form.submit()).toEqual({ kind: 'cancelled' });
		expect(form.errors).toEqual({});
		expect(form.formError).toBeNull();
		expect(form.location).toBe('Made-up Courts');
		expect(form.players13OrOlder).toBe(true);
	});

	it('puts the 413 on the file, with the size copy', async () => {
		create.mockRejectedValue(appError({ kind: 'server', status: 413, code: 'too_large' }));
		const form = filled();
		expect((await form.submit()).kind).toBe('failed');
		expect(form.errors).toEqual({ file: FILE_TOO_LARGE });
	});

	it('puts 422 field errors on their fields, with or without the form prefix', async () => {
		create.mockRejectedValue(
			appError({
				kind: 'validation',
				status: 422,
				code: 'validation_error',
				fields: {
					'form.players_13_or_older': ['Confirm that every player in the file is 13 or older.'],
					game_target: ['Input should be 11, 15 or 21'],
					'form.location': ['Too long.'],
					'file.file': ['Field required']
				}
			})
		);
		const form = filled();
		await form.submit();
		expect(form.errors).toEqual({
			players_13_or_older: 'Confirm that every player in the file is 13 or older.',
			game_target: 'Input should be 11, 15 or 21',
			location: 'Too long.',
			file: 'Field required'
		});
		expect(form.formError).toBeNull();
	});

	it('shows a 422 for another field at the form level', async () => {
		create.mockRejectedValue(
			appError({
				kind: 'validation',
				status: 422,
				code: 'validation_error',
				fields: { 'form.other': ['Not this one.'] }
			})
		);
		const form = filled();
		await form.submit();
		expect(form.formError?.message).toBe('Not this one.');
	});

	it('says the Event is gone on a 404', async () => {
		create.mockRejectedValue(appError({ kind: 'not_found', status: 404, code: 'not_found' }));
		const form = filled();
		expect(await form.submit()).toEqual({ kind: 'failed' });
		expect(form.formError).toEqual({ message: UPLOAD_GONE, twoFactorLink: false });
	});

	it('says two-factor is needed on 403 mfa_required, linking setup unless it is on', async () => {
		create.mockRejectedValue(appError({ kind: 'forbidden', status: 403, code: 'mfa_required' }));
		session.mfaEnrolled = null;
		const form = filled();
		await form.submit();
		expect(form.formError).toEqual({ message: UPLOAD_NEEDS_TWO_FACTOR, twoFactorLink: true });
		session.mfaEnrolled = true;
		await form.submit();
		expect(form.formError).toEqual({ message: UPLOAD_NEEDS_TWO_FACTOR, twoFactorLink: false });
	});

	it('asks to check the connection on a network failure, keeping the values', async () => {
		create.mockRejectedValue(appError({ kind: 'network', status: null, code: 'network' }));
		const form = filled();
		form.location = 'Made-up Courts';
		await form.submit();
		expect(form.formError).toEqual({ message: NETWORK_PROBLEM, twoFactorLink: false });
		expect(form.location).toBe('Made-up Courts');
		expect(form.file).not.toBeNull();
	});

	it('drops an answer for an account that is gone, changing nothing', async () => {
		create.mockRejectedValue(new services.AccountChanged());
		const form = filled();
		expect(await form.submit()).toEqual({ kind: 'dropped' });
		expect(form.errors).toEqual({});
		expect(form.formError).toBeNull();
	});

	it('clears earlier errors on the next submit', async () => {
		create.mockRejectedValueOnce(appError({ kind: 'network', status: null, code: 'network' }));
		create.mockResolvedValueOnce(pending);
		const form = filled();
		await form.submit();
		await form.submit();
		expect(form.formError).toBeNull();
	});
});
