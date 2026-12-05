/**
 * "Become an organizer" (#424): `createOrganizer` against the mock API, and the form's state, each
 * refusal to its copy. The backend decides who may create one; these only say what it answered.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { AppError, allauthParams, createApi, type Api } from '#lib/api/index.js';
import { session } from '#lib/features/auth/index.js';
import { MOCK_PASSWORD, VERIFIED_EMAIL } from '#lib/mocks/fixtures.js';
import { useMockApi } from '#lib/mocks/node.js';
import { ORGANIZER_CREATE_LIMIT, mockStore } from '#lib/mocks/store.js';
import {
	CREATE_EMAIL_UNVERIFIED,
	CREATE_FAILED,
	CREATE_LIMIT,
	ENTER_ORGANIZER_NAME
} from './copy.js';
import { CreateOrganizerForm, createErrorCopy } from './create-organizer-form.svelte.js';
import { createOrganizer } from './services.js';

useMockApi();

const BASE = 'http://localhost';

/** The real client with a cookie jar. */
function jarApi(): Api {
	const jar = new Map<string, string>();
	const fetchWithJar: typeof fetch = async (input, init) => {
		const response = await fetch(new Request(input, init));
		for (const line of response.headers.getSetCookie()) {
			const [pair] = line.split(';');
			const [name, ...value] = pair.split('=');
			jar.set(name.trim(), value.join('='));
		}
		return response;
	};
	const getCookies = () => [...jar].map(([k, v]) => `${k}=${v}`).join('; ');
	return createApi({ baseUrl: BASE, fetch: fetchWithJar, getCookies });
}

let api: Api;

beforeEach(async () => {
	api = jarApi();
	await api.allauth.POST('/_allauth/{client}/v1/auth/login', {
		params: allauthParams,
		body: { email: VERIFIED_EMAIL, password: MOCK_PASSWORD }
	});
	session.apply({ status: 'signed_in', email: VERIFIED_EMAIL });
});
afterEach(() => session.reset());

const appError = (status: number, fields: Record<string, string[]> = {}, retryAfter?: number) =>
	new AppError({
		kind: status === 422 ? 'validation' : status === 429 ? 'throttled' : 'conflict',
		status,
		code: 'x',
		message: 'Backend text.',
		fields,
		...(retryAfter === undefined ? {} : { retryAfter })
	});

describe('createOrganizer', () => {
	it('creates the organizer and reads the memberships again, so the account is a member', async () => {
		expect(session.isOrganizer).toBe(false);
		const created = await createOrganizer('Saltmarsh Open Play', { api });
		expect(created).toMatchObject({ name: 'Saltmarsh Open Play', role: 'admin', verified: false });
		expect(session.organizers).toEqual([created]);
		expect(session.isOrganizer).toBe(true);
	});

	it('throws the 409 past the limit', async () => {
		for (let i = 0; i < ORGANIZER_CREATE_LIMIT; i++) await createOrganizer(`Ladder ${i}`, { api });
		await expect(createOrganizer('One too many', { api })).rejects.toMatchObject({ status: 409 });
	});
});

describe('CreateOrganizerForm', () => {
	it('asks for a name before it sends anything', async () => {
		const form = new CreateOrganizerForm();
		form.name = '   ';
		expect(await form.submit({ api })).toEqual({ kind: 'invalid' });
		expect(form.nameError).toBe(ENTER_ORGANIZER_NAME);
		expect(mockStore.accountByEmail(VERIFIED_EMAIL)?.organizers ?? []).toEqual([]);
	});

	it('sends the trimmed name and answers created', async () => {
		const form = new CreateOrganizerForm();
		form.name = '  Saltmarsh Open Play ';
		const outcome = await form.submit({ api });
		expect(outcome).toMatchObject({ kind: 'created', organizer: { name: 'Saltmarsh Open Play' } });
		expect(form.submitting).toBe(false);
		expect(form.formError).toBe('');
	});

	it('shows the limit copy on a 409 from the backend', async () => {
		for (let i = 0; i < ORGANIZER_CREATE_LIMIT; i++) await createOrganizer(`Ladder ${i}`, { api });
		const form = new CreateOrganizerForm();
		form.name = 'One too many';
		expect(await form.submit({ api })).toEqual({ kind: 'failed' });
		expect(form.formError).toBe(CREATE_LIMIT);
	});

	it('drops the answer when another account signed in meanwhile', async () => {
		const form = new CreateOrganizerForm();
		form.name = 'Saltmarsh Open Play';
		const sending = form.submit({ api });
		session.apply({ status: 'signed_in', email: 'someone-else@example.com' });
		expect(await sending).toEqual({ kind: 'dropped' });
	});
});

describe('createErrorCopy', () => {
	it.each([
		[appError(403), '', CREATE_EMAIL_UNVERIFIED],
		[appError(409), '', CREATE_LIMIT],
		[appError(422, { name: ['Enter a name.'] }), 'Enter a name.', ''],
		[
			appError(422, { website: ['Extra inputs are not permitted'] }),
			'',
			'Extra inputs are not permitted'
		],
		[appError(429, {}, 1800), '', 'Too many requests. Try again in 30 minutes.'],
		[new Error('boom'), '', CREATE_FAILED]
	])('maps %o', (error, field, form) => {
		expect(createErrorCopy(error)).toEqual({ field, form });
	});
});
