/** The club form's state: what is sent, and where each refusal shows. Made-up clubs only. */
import { describe, expect, it, vi } from 'vitest';
import { AGREEMENTS_REQUIRED, AppError, type AppErrorFields } from '#lib/api/index.js';
import { AccountChanged } from '#lib/features/organizer/index.js';
import { ClubForm } from './club-form.svelte.js';
import {
	CREATE_EMAIL_UNVERIFIED,
	CREATE_LIMIT,
	CREATE_UNCLEAR,
	ENTER_CLUB_NAME,
	NOT_SAVED,
	createProblem
} from './copy.js';

const refusal = (fields: Partial<AppErrorFields>) =>
	new AppError({
		kind: 'server',
		status: 500,
		code: 'x',
		message: 'Backend text.',
		fields: {},
		...fields
	});

const OSIER = { name: 'Osier Lane Club', city: 'Fenwater', region: 'North Fen' };

function filled(values: Partial<typeof OSIER> = {}) {
	const form = new ClubForm();
	Object.assign(form.values, { ...OSIER, ...values });
	return form;
}

describe('ClubForm', () => {
	it('asks for a name before it sends anything', async () => {
		const send = vi.fn();
		const form = filled({ name: '   ' });
		expect(await form.submit(send, createProblem)).toBe('invalid');
		expect(form.errors.name).toBe(ENTER_CLUB_NAME);
		expect(form.firstError).toBe('name');
		expect(send).not.toHaveBeenCalled();
	});

	it('sends trimmed values, and an empty city and region as none', async () => {
		const send = vi.fn(async () => {});
		const form = filled({ name: '  Osier Lane Club ', city: ' ', region: '' });
		expect(await form.submit(send, createProblem)).toBe('done');
		expect(send).toHaveBeenCalledExactlyOnceWith({
			name: 'Osier Lane Club',
			city: '',
			region: ''
		});
	});

	it('sends one at a time', async () => {
		let answer = () => {};
		const send = vi.fn(() => new Promise<void>((resolve) => (answer = resolve)));
		const form = filled();
		const first = form.submit(send, createProblem);
		expect(form.busy).toBe(true);
		expect(await form.submit(send, createProblem)).toBe('busy');
		answer();
		expect(await first).toBe('done');
		expect(form.busy).toBe(false);
		expect(send).toHaveBeenCalledOnce();
	});

	it('puts each 422 message on its field, and any other on the form', async () => {
		const form = filled();
		const send = async () => {
			throw refusal({
				status: 422,
				kind: 'validation',
				fields: { name: ['Bad name.'], region: ['Bad region.'], club: ['Other.'] }
			});
		};
		expect(await form.submit(send, createProblem)).toBe('refused');
		expect(form.errors).toEqual({ name: 'Bad name.', city: '', region: 'Bad region.' });
		expect(form.problem).toBe('Other.');
		expect(await form.submit(async () => {}, createProblem)).toBe('done');
		expect([form.errors.name, form.problem]).toEqual(['', '']);
	});

	it.each([
		[
			'an unverified email',
			{ status: 403, kind: 'forbidden', code: 'forbidden' },
			CREATE_EMAIL_UNVERIFIED
		],
		['the limit', { status: 409, kind: 'conflict', code: 'create_limit' }, CREATE_LIMIT],
		[
			'the updated terms',
			{ status: 403, kind: 'forbidden', code: AGREEMENTS_REQUIRED },
			'Backend text.'
		],
		[
			'too many',
			{ status: 429, kind: 'throttled', retryAfter: 120 },
			'Too many requests. Try again in 2 minutes.'
		],
		['a 422 with no field', { status: 422, kind: 'validation' }, 'Backend text.'],
		['a server error', {}, CREATE_UNCLEAR],
		['no answer', { status: null, kind: 'network' }, CREATE_UNCLEAR],
		['a 404', { status: 404, kind: 'not_found', code: 'not_found' }, NOT_SAVED]
	] as const)('says what stopped it: %s', async (_, fields, message) => {
		const form = filled();
		const send = async () => {
			throw refusal(fields as Partial<AppErrorFields>);
		};
		expect(await form.submit(send, createProblem)).toBe('refused');
		expect(form.problem).toBe(message);
	});

	it('says nothing after another account signed in, and something for an unknown failure', async () => {
		const form = filled();
		expect(
			await form.submit(async () => {
				throw new AccountChanged();
			}, createProblem)
		).toBe('dropped');
		expect(form.problem).toBe('');
		await form.submit(async () => {
			throw new Error('odd');
		}, createProblem);
		expect(form.problem).toBe(NOT_SAVED);
	});
});
