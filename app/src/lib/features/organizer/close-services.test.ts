/**
 * Closing an organizer (frontend#994, backend ADR 0054 as amended): what the app sends, and what it
 * makes of an answer that doesn't say whether it worked. Only a 204 is "closed". Against the mocks,
 * with made-up organizers and players only.
 */
import { HttpResponse, http } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppError, allauthParams, createApi, type Api } from '#lib/api/index.js';
import {
	ReauthCancelled,
	loadAccountState,
	reauthPrompt,
	session
} from '#lib/features/auth/index.js';
// eslint-disable-next-line boundaries/dependencies -- what the code prompt itself calls
import { reauthenticateMfa } from '#lib/features/auth/services.js';
import {
	BRACKENMOOR,
	CAPTAIN_EMAIL,
	MALLOWFEN,
	MOCK_PASSWORD,
	MOCK_TOTP_CODE
} from '#lib/mocks/fixtures.js';
import { server, useMockApi } from '#lib/mocks/node.js';
import { mockStore } from '#lib/mocks/store.js';
import { AccountChanged, closeOrganizer } from './services.js';

useMockApi();

const READ = 'GET /api/v1/organizer/organizers';
const CLOSE = `POST /api/v1/organizer/organizers/${MALLOWFEN}/close`;
const CLOSE_URL = `*/api/v1/organizer/organizers/${MALLOWFEN}/close`;
const READ_URL = '*/api/v1/organizer/organizers';

let api: Api;
let calls: string[];
/** Changes the next answers: it gets the request, and the answer the mocks gave. */
let onAnswer: ((name: string) => void | Promise<void>) | null;

function browserApi(): Api {
	const jar = new Map<string, string>();
	const withJar: typeof fetch = async (input, init) => {
		const request = new Request(input, init);
		const name = `${request.method} ${new URL(request.url).pathname}`;
		calls.push(name);
		const response = await fetch(request);
		for (const line of response.headers.getSetCookie()) {
			const [key, ...value] = line.split(';')[0].split('=');
			jar.set(key.trim(), value.join('='));
		}
		await onAnswer?.(name);
		return response;
	};
	const getCookies = () => [...jar].map(([k, v]) => `${k}=${v}`).join('; ');
	return createApi({ baseUrl: 'http://localhost', fetch: withJar, getCookies });
}

beforeEach(async () => {
	calls = [];
	onAnswer = null;
	api = browserApi();
	session.reset();
	await api.allauth.POST('/_allauth/{client}/v1/auth/login', {
		params: allauthParams,
		body: { email: CAPTAIN_EMAIL, password: MOCK_PASSWORD }
	});
	await api.allauth.POST('/_allauth/{client}/v1/auth/2fa/authenticate', {
		params: allauthParams,
		body: { code: MOCK_TOTP_CODE }
	});
	session.apply({ status: 'signed_in', email: CAPTAIN_EMAIL });
	await loadAccountState({ api });
	calls.length = 0;
});
afterEach(() => {
	reauthPrompt.settle(false);
	session.reset();
});

const close = () => closeOrganizer(MALLOWFEN, { api });
const own = () => mockStore.accountByEmail(CAPTAIN_EMAIL)!.organizers!;
const inApp = () => session.organizers?.find((m) => m.organizer === MALLOWFEN);
/** Gone on the backend, as when another admin closed it. */
const goneThere = () => mockStore.removeMembership(CAPTAIN_EMAIL, MALLOWFEN);
const failure = (status: number, code: string) => () =>
	HttpResponse.json({ code, message: 'Made up.', errors: [] }, { status });
const listDown = () => server.use(http.get(READ_URL, failure(503, 'internal')));

describe('a 204', () => {
	it('is closed, with one call, and leaves the membership to the caller', async () => {
		expect(await close()).toBe('closed');
		expect(calls).toEqual([CLOSE]);
		// The page has to leave before the app drops it.
		expect(inApp()).toBeDefined();
		expect(own().map((m) => m.organizer)).toEqual([BRACKENMOOR]);
	});

	it('never lets a read of the memberships that was out write the list', async () => {
		let release!: () => void;
		const held = new Promise<void>((resolve) => (release = resolve));
		onAnswer = (name) => (name === READ ? held : undefined);
		const reading = loadAccountState({ api });
		await vi.waitFor(() => expect(calls).toContain(READ));
		await close();
		session.organizers = session.organizers!.filter((m) => m.organizer !== MALLOWFEN);
		release();
		await reading;
		expect(inApp()).toBeUndefined();
	});
});

describe('an answer that does not say whether it worked', () => {
	const answers = [
		['a 404', () => server.use(http.post(CLOSE_URL, failure(404, 'not_found'))), 'not_found'],
		['a 503', () => server.use(http.post(CLOSE_URL, failure(503, 'internal'))), 'server'],
		['no connection', () => server.use(http.post(CLOSE_URL, () => HttpResponse.error())), 'network']
	] as const;

	it.each(answers)('%s is "gone" when the organizer is not in the list', async (_, answer) => {
		answer();
		goneThere();
		expect(await close()).toBe('gone');
		expect(calls).toEqual([CLOSE, READ]);
		expect(inApp()).toBeDefined();
	});

	it.each(answers)('%s is thrown when the organizer is still there', async (_, answer, kind) => {
		answer();
		own().find((m) => m.organizer === MALLOWFEN)!.role = 'match_manager';
		await expect(close()).rejects.toMatchObject({ kind });
		expect(calls).toEqual([CLOSE, READ]);
		// The row shows what the read said.
		expect(inApp()?.role).toBe('match_manager');
	});

	it.each(answers)('%s is thrown when the list cannot be read', async (_, answer, kind) => {
		answer();
		listDown();
		await expect(close()).rejects.toMatchObject({ kind });
		expect(calls).toEqual([CLOSE, READ]);
		expect(inApp()?.role).toBe('admin');
		expect(session.organizersFailed).toBe(false);
	});

	it('is "gone" when the close worked and its answer got lost', async () => {
		onAnswer = (name) => {
			if (name === CLOSE) throw new TypeError('Failed to fetch');
		};
		expect(await close()).toBe('gone');
	});
});

describe('a refusal', () => {
	it.each(['already_verified', 'request_open'])(
		'reads the membership again after %s, so the row matches',
		async (code) => {
			const membership = own().find((m) => m.organizer === MALLOWFEN)!;
			membership.verified = code === 'already_verified';
			membership.verification_requested = code === 'request_open';
			server.use(http.post(CLOSE_URL, failure(409, code)));
			await expect(close()).rejects.toMatchObject({ status: 409, code });
			expect(calls).toEqual([CLOSE, READ]);
			expect(inApp()).toMatchObject({
				verified: membership.verified,
				verification_requested: membership.verification_requested
			});
		}
	);

	it('keeps the reason when that read fails', async () => {
		listDown();
		server.use(http.post(CLOSE_URL, failure(409, 'request_open')));
		await expect(close()).rejects.toMatchObject({ code: 'request_open' });
		expect(inApp()).toMatchObject({ verification_requested: false });
	});

	it.each([
		[409, 'organizer_has_events'],
		[409, 'organizer_owns_application'],
		[403, 'mfa_required'],
		[403, 'forbidden'],
		[429, 'throttled']
	])('reads nothing after a %i %s', async (status, code) => {
		server.use(http.post(CLOSE_URL, failure(status, code)));
		await expect(close()).rejects.toMatchObject({ status, code });
		expect(calls).toEqual([CLOSE]);
	});
});

describe('the recent two-factor step', () => {
	beforeEach(() => mockStore.ageSteps());

	it('asks for a code only, and closes after it', async () => {
		const closing = close();
		await vi.waitFor(() => expect(reauthPrompt.request?.methods).toEqual(['code']));
		await reauthenticateMfa(MOCK_TOTP_CODE, { api });
		reauthPrompt.settle(true);
		expect(await closing).toBe('closed');
		expect(calls.filter((call) => call === CLOSE)).toHaveLength(2);
	});

	it('closes nothing when the prompt is canceled', async () => {
		const closing = close();
		closing.catch(() => {});
		await vi.waitFor(() => expect(reauthPrompt.request).not.toBeNull());
		reauthPrompt.settle(false);
		await expect(closing).rejects.toBeInstanceOf(ReauthCancelled);
		expect(calls).toEqual([CLOSE]);
		expect(own()).toHaveLength(2);
	});

	it('counts as not sent when the two-factor settings cannot be read', async () => {
		session.passwordless = true;
		session.mfaEnrolled = null;
		server.use(http.get('*/_allauth/browser/v1/account/authenticators', failure(503, 'internal')));
		await expect(close()).rejects.toMatchObject({ kind: 'server', code: 'two_factor_unread' });
		expect(calls).not.toContain(READ);
	});
});

it('drops the outcome when another account signed in here meanwhile', async () => {
	onAnswer = (name) => {
		if (name !== CLOSE) return;
		session.apply({ status: 'signed_in', email: 'second@example.com' });
	};
	await expect(close()).rejects.toBeInstanceOf(AccountChanged);
	expect(calls).toEqual([CLOSE]);
});

describe('the check before each send', () => {
	const checked = (check: () => Promise<void>) => closeOrganizer(MALLOWFEN, { api, check });
	const lost = () =>
		new AppError({
			kind: 'network',
			status: null,
			code: 'network',
			message: "We can't reach the server.",
			fields: {}
		});
	const sends = () => calls.filter((call) => call === CLOSE).length;

	it('runs before the only send', async () => {
		const at: number[] = [];
		expect(await checked(async () => void at.push(sends()))).toBe('closed');
		expect(at).toEqual([0]);
	});

	it('runs again before the send that follows the code', async () => {
		mockStore.ageSteps();
		const at: number[] = [];
		const closing = checked(async () => void at.push(sends()));
		await vi.waitFor(() => expect(reauthPrompt.request).not.toBeNull());
		await reauthenticateMfa(MOCK_TOTP_CODE, { api });
		reauthPrompt.settle(true);
		expect(await closing).toBe('closed');
		expect(at).toEqual([0, 1]);
	});

	it('sends nothing, and reads nothing, when it stops or fails', async () => {
		for (const stop of [new ReauthCancelled(), lost()]) {
			await expect(checked(() => Promise.reject(stop))).rejects.toBe(stop);
		}
		expect(calls).toEqual([]);
	});

	it.each([
		['stops', () => new ReauthCancelled()],
		['fails', lost]
	])('sends nothing more, and reads nothing more, when it %s after the code', async (_, stop) => {
		mockStore.ageSteps();
		const error = stop();
		let runs = 0;
		const closing = checked(async () => {
			if (++runs === 2) throw error;
		});
		closing.catch(() => {});
		await vi.waitFor(() => expect(reauthPrompt.request).not.toBeNull());
		await reauthenticateMfa(MOCK_TOTP_CODE, { api });
		reauthPrompt.settle(true);
		await expect(closing).rejects.toBe(error);
		expect(sends()).toBe(1);
		expect(calls.filter((call) => call === READ)).toHaveLength(1);
		expect(own()).toHaveLength(2);
	});
});
