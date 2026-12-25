/**
 * The results file services against the mocks, through the real client: the Event lookup, the
 * multipart upload with its two-factor step, the report read, and the account guard (an answer
 * that lands after another account signed in is dropped).
 */
import { HttpResponse, http } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { allauthParams, createApi, isAppError, type Api } from '#lib/api/index.js';
import { ReauthCancelled, reauthPrompt, session } from '#lib/features/auth/index.js';
import {
	MANAGER_EMAIL,
	MOCK_PASSWORD,
	MOCK_TOTP_CODE,
	ORGANIZER_EMAIL,
	PLAYERS
} from '#lib/mocks/fixtures.js';
import { server, useMockApi } from '#lib/mocks/node.js';
import { mockStore } from '#lib/mocks/store.js';
import {
	AccountChanged,
	createResultsFile,
	findOrganizerEvent,
	getResultsFile,
	previewResultsFile
} from './services.js';

useMockApi();

const BASE = 'http://localhost';
const EVENT = 'E-SEED-0002';

/** The real client with a cookie jar. `afterAnswer` runs once an answer is in, before it is read. */
function browserApi() {
	const jar = new Map<string, string>();
	const calls: string[] = [];
	const hooks = { afterAnswer: null as null | (() => void) };
	const fetchWithJar: typeof fetch = async (input, init) => {
		const request = new Request(input, init);
		const url = new URL(request.url);
		calls.push(`${request.method} ${url.pathname}${url.search}`);
		const response = await fetch(request);
		for (const line of response.headers.getSetCookie()) {
			const [pair] = line.split(';');
			const [name, ...value] = pair.split('=');
			jar.set(name.trim(), value.join('='));
		}
		hooks.afterAnswer?.();
		return response;
	};
	const getCookies = () => [...jar].map(([k, v]) => `${k}=${v}`).join('; ');
	return { api: createApi({ baseUrl: BASE, fetch: fetchWithJar, getCookies }), calls, hooks };
}

let api: Api;
let calls: string[];
let hooks: { afterAnswer: null | (() => void) };

async function signIn(email: string) {
	mockStore.logout();
	const login = await api.allauth.POST('/_allauth/{client}/v1/auth/login', {
		params: allauthParams,
		body: { email, password: MOCK_PASSWORD }
	});
	if (login.response.status === 401) {
		await api.allauth.POST('/_allauth/{client}/v1/auth/2fa/authenticate', {
			params: allauthParams,
			body: { code: MOCK_TOTP_CODE }
		});
	}
	session.apply({ status: 'signed_in', email });
	calls.length = 0;
}

async function refusal(call: Promise<unknown>) {
	const error = await call.then(
		() => null,
		(e: unknown) => e
	);
	if (!isAppError(error)) throw new Error(`expected an AppError, got ${String(error)}`);
	return error;
}

/** Another account signs in on this device while an answer is on its way. */
function otherAccountSignsIn() {
	hooks.afterAnswer = () => {
		hooks.afterAnswer = null;
		session.apply({ status: 'signed_in', email: 'someone-else@example.com' });
	};
}

const tamsin = PLAYERS.find((p) => p.key === 'tamsin')!;
const oren = PLAYERS.find((p) => p.key === 'oren')!;
const HEADER =
	'matchType,scoreType,event,date,playerA1,playerA1Id,playerA2,playerA2Id,playerB1,playerB1Id,playerB2,playerB2Id,teamAGame1,teamBGame1,teamAGame2,teamBGame2,teamAGame3,teamBGame3,teamAGame4,teamBGame4,teamAGame5,teamBGame5';
const ROW = `S,RALLY,,2026-10-10,${tamsin.displayName},${tamsin.code},,,${oren.displayName},${oren.code},,,11,7,,,,,,,,`;
const csvFile = (text = `${HEADER}\n${ROW}`) =>
	new File([text], 'results.csv', { type: 'text/csv' });

const input = (overrides: Partial<Parameters<typeof createResultsFile>[1]> = {}) => ({
	file: csvFile(),
	gameTarget: 11 as const,
	winBy: 2 as const,
	scoreCap: null,
	location: '',
	...overrides
});

beforeEach(() => {
	// Days after the Event, so its results are still in time.
	vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-10-20T12:00:00Z') });
	({ api, calls, hooks } = browserApi());
	session.reset();
});

afterEach(() => {
	reauthPrompt.settle(false);
	session.reset();
	vi.useRealTimers();
});

describe('findOrganizerEvent', () => {
	it('finds an Event by its code, in any case and without hyphens', async () => {
		await signIn(MANAGER_EMAIL);
		const event = await findOrganizerEvent('e-seed0002', { api });
		expect(event).toMatchObject({ code: EVENT, name: 'Larkspur Fall Classic' });
		expect(calls).toEqual(['GET /api/v1/organizer/events?limit=100&offset=0']);
	});

	it('is null for an Event the list does not have', async () => {
		await signIn(MANAGER_EMAIL);
		expect(await findOrganizerEvent('E-NONE-0000', { api })).toBeNull();
	});

	it('reads at most 10 pages of 100', async () => {
		await signIn(MANAGER_EMAIL);
		server.use(
			http.get('*/api/v1/organizer/events', ({ request }) => {
				const offset = Number(new URL(request.url).searchParams.get('offset'));
				const items = Array.from({ length: 100 }, (_, i) => ({
					code: `E-FILL-${offset + i}`,
					name: 'Made-up Filler',
					kind: 'league',
					organizer: 'G-K7MQ-2RD4',
					club: null,
					start_date: '2026-01-01',
					end_date: '2026-01-01'
				}));
				return HttpResponse.json({ items, count: 5000 });
			})
		);
		expect(await findOrganizerEvent(EVENT, { api })).toBeNull();
		expect(calls).toHaveLength(10);
		expect(calls.at(-1)).toBe('GET /api/v1/organizer/events?limit=100&offset=900');
	});

	it('drops the answer when another account signed in meanwhile', async () => {
		await signIn(MANAGER_EMAIL);
		otherAccountSignsIn();
		await expect(findOrganizerEvent(EVENT, { api })).rejects.toBeInstanceOf(AccountChanged);
	});
});

describe('createResultsFile', () => {
	it('sends the file as multipart and gets the file pending', async () => {
		await signIn(MANAGER_EMAIL);
		const file = await createResultsFile(
			EVENT,
			input({ gameTarget: 21, location: 'Made-up Courts' }),
			{ api }
		);
		expect(file).toMatchObject({
			event: EVENT,
			status: 'pending',
			gameTarget: 21,
			location: 'Made-up Courts'
		});
		expect(calls).toEqual([`POST /api/v1/organizer/events/${EVENT}/results-files`]);
	});

	it('asks for a code when the two-factor step is old, then sends once more', async () => {
		await signIn(MANAGER_EMAIL);
		session.mfaEnrolled = true;
		mockStore.ageSteps();
		const upload = createResultsFile(EVENT, input(), { api });
		await vi.waitFor(() => expect(reauthPrompt.request?.methods).toEqual(['code']));
		await api.allauth.POST('/_allauth/{client}/v1/auth/2fa/reauthenticate', {
			params: allauthParams,
			body: { code: MOCK_TOTP_CODE }
		});
		reauthPrompt.settle(true);
		expect((await upload).status).toBe('pending');
		const posts = calls.filter((c) => c.startsWith('POST /api/v1/organizer'));
		expect(posts).toHaveLength(2);
	});

	it('throws ReauthCancelled on Cancel, with no second send', async () => {
		await signIn(MANAGER_EMAIL);
		mockStore.ageSteps();
		const upload = createResultsFile(EVENT, input(), { api });
		await vi.waitFor(() => expect(reauthPrompt.request).not.toBeNull());
		reauthPrompt.settle(false);
		await expect(upload).rejects.toBeInstanceOf(ReauthCancelled);
		expect(calls.filter((c) => c.startsWith('POST'))).toHaveLength(1);
	});

	it('throws the 404 and reads the memberships again', async () => {
		await signIn(ORGANIZER_EMAIL);
		const error = await refusal(createResultsFile(EVENT, input(), { api }));
		expect(error.status).toBe(404);
		expect(calls).toContain('GET /api/v1/organizer/organizers');
	});

	it('throws the 413 for a file over 1 MiB', async () => {
		await signIn(MANAGER_EMAIL);
		const big = csvFile(`${HEADER}\n${ROW}\n${' '.repeat(1_048_576)}`);
		const error = await refusal(createResultsFile(EVENT, input({ file: big }), { api }));
		expect(error.status).toBe(413);
	});

	it('sends the file with no age confirmation, which the backend no longer asks for', async () => {
		await signIn(MANAGER_EMAIL);
		const file = await createResultsFile(EVENT, input(), { api });
		expect(file).toMatchObject({ status: 'pending' });
	});

	it('drops the answer when another account signed in meanwhile', async () => {
		await signIn(MANAGER_EMAIL);
		otherAccountSignsIn();
		await expect(createResultsFile(EVENT, input(), { api })).rejects.toBeInstanceOf(AccountChanged);
	});

	it('drops a refusal too when another account signed in meanwhile, reading nothing more', async () => {
		await signIn(ORGANIZER_EMAIL);
		otherAccountSignsIn();
		await expect(createResultsFile(EVENT, input(), { api })).rejects.toBeInstanceOf(AccountChanged);
		expect(calls).not.toContain('GET /api/v1/organizer/organizers');
	});
});

describe('previewResultsFile', () => {
	it('sends the same form as the upload to the preview, and nothing is recorded', async () => {
		await signIn(MANAGER_EMAIL);
		const forms: FormData[] = [];
		server.events.on('request:start', async ({ request }) => {
			if (request.method === 'POST') forms.push(await request.clone().formData());
		});
		const sent = input({ gameTarget: 21, location: 'Made-up Courts' });
		const preview = await previewResultsFile(EVENT, sent, { api });
		expect(preview).toMatchObject({ error: null, recorded: 0, failed: 1 });
		expect(preview.rows[0]).toMatchObject({ row: 2, sequence: 1, result: 'failed' });
		expect(calls).toEqual([`POST /api/v1/organizer/events/${EVENT}/results-files/preview`]);
		expect(mockStore.state.resultsFiles ?? []).toEqual([]);

		await createResultsFile(EVENT, sent, { api });
		await vi.waitFor(() => expect(forms).toHaveLength(2));
		server.events.removeAllListeners();
		const [previewed, recorded] = await Promise.all(
			forms.map(async (form) =>
				Promise.all(
					[...form].map(async ([name, value]) => [
						name,
						value instanceof File ? [value.name, await value.text()] : value
					])
				)
			)
		);
		expect(previewed).toEqual(recorded);
		expect(previewed.slice(1)).toEqual([
			['game_target', '21'],
			['win_by', '2'],
			['location', 'Made-up Courts']
		]);
	});

	it('sends the win by and the cap with both, and OPEN stores them', async () => {
		await signIn(MANAGER_EMAIL);
		const forms: FormData[] = [];
		server.events.on('request:start', async ({ request }) => {
			if (request.method === 'POST') forms.push(await request.clone().formData());
		});
		const sent = input({ winBy: 1, scoreCap: 15 });
		await previewResultsFile(EVENT, sent, { api });
		const file = await createResultsFile(EVENT, sent, { api });
		await vi.waitFor(() => expect(forms).toHaveLength(2));
		server.events.removeAllListeners();
		for (const form of forms) {
			expect([form.get('win_by'), form.get('score_cap')]).toEqual(['1', '15']);
		}
		expect(file).toMatchObject({ winBy: 1, scoreCap: 15 });
	});

	it('asks for a code when the two-factor step is old, then sends once more', async () => {
		await signIn(MANAGER_EMAIL);
		session.mfaEnrolled = true;
		mockStore.ageSteps();
		const preview = previewResultsFile(EVENT, input(), { api });
		await vi.waitFor(() => expect(reauthPrompt.request?.methods).toEqual(['code']));
		await api.allauth.POST('/_allauth/{client}/v1/auth/2fa/reauthenticate', {
			params: allauthParams,
			body: { code: MOCK_TOTP_CODE }
		});
		reauthPrompt.settle(true);
		expect((await preview).recorded).toBe(1);
	});

	it('throws ReauthCancelled on Cancel, with no second send', async () => {
		await signIn(MANAGER_EMAIL);
		mockStore.ageSteps();
		const preview = previewResultsFile(EVENT, input(), { api });
		await vi.waitFor(() => expect(reauthPrompt.request).not.toBeNull());
		reauthPrompt.settle(false);
		await expect(preview).rejects.toBeInstanceOf(ReauthCancelled);
		expect(calls.filter((c) => c.startsWith('POST'))).toHaveLength(1);
	});

	it('throws the 404 and reads the memberships again', async () => {
		await signIn(ORGANIZER_EMAIL);
		const error = await refusal(previewResultsFile(EVENT, input(), { api }));
		expect(error.status).toBe(404);
		expect(calls).toContain('GET /api/v1/organizer/organizers');
	});

	it('throws the 413 for a file over 1 MiB', async () => {
		await signIn(MANAGER_EMAIL);
		const big = csvFile(' '.repeat(1_048_577));
		const error = await refusal(previewResultsFile(EVENT, input({ file: big }), { api }));
		expect(error.status).toBe(413);
	});

	it('drops the answer when another account signed in meanwhile', async () => {
		await signIn(MANAGER_EMAIL);
		otherAccountSignsIn();
		await expect(previewResultsFile(EVENT, input(), { api })).rejects.toBeInstanceOf(
			AccountChanged
		);
	});
});

describe('getResultsFile', () => {
	async function uploaded() {
		await signIn(MANAGER_EMAIL);
		const file = await createResultsFile(EVENT, input(), { api });
		calls.length = 0;
		return file.code;
	}

	it('reads the report: pending first, then done', async () => {
		const code = await uploaded();
		expect((await getResultsFile(code, { api })).status).toBe('pending');
		const done = await getResultsFile(code, { api });
		expect(done).toMatchObject({ status: 'done', recorded: 1, failed: 0 });
		expect(done.rows[0]).toMatchObject({ row: 2, result: 'recorded' });
		expect(calls).toEqual([
			`GET /api/v1/organizer/results-files/${code}`,
			`GET /api/v1/organizer/results-files/${code}`
		]);
	});

	it('throws the 404 for an unknown code', async () => {
		await signIn(MANAGER_EMAIL);
		expect((await refusal(getResultsFile('F-NONE-0000', { api }))).status).toBe(404);
	});

	it('drops the answer when another account signed in meanwhile', async () => {
		const code = await uploaded();
		otherAccountSignsIn();
		await expect(getResultsFile(code, { api })).rejects.toBeInstanceOf(AccountChanged);
	});

	it('drops the answer after a sign-out meanwhile', async () => {
		const code = await uploaded();
		hooks.afterAnswer = () => {
			hooks.afterAnswer = null;
			session.apply({ status: 'signed_out' });
		};
		await expect(getResultsFile(code, { api })).rejects.toBeInstanceOf(AccountChanged);
	});
});
