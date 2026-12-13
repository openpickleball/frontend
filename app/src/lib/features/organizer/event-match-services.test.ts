/**
 * An Event's matches for its organizer (plan `organizer-event-matches`): the list, the lookup of
 * one match, and add, correct and void, against the mocks through the real client. Each change
 * asks for a two-factor step when the backend wants one, and an answer that lands after another
 * account signed in is dropped.
 */
import { HttpResponse, http } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { allauthParams, createApi, isAppError, type Api } from '#lib/api/index.js';
import { parseMatchCode, parsePlayerCode, type MatchInput } from '#lib/domain/index.js';
import { ReauthCancelled, reauthPrompt, session } from '#lib/features/auth/index.js';
import {
	DISPUTED,
	DURING,
	LEAGUE,
	adminWithTwoFactor,
	codeOf,
	leagueMatch
} from '#lib/mocks/event-matches-testing.js';
import { MOCK_PASSWORD, MOCK_TOTP_CODE, ORGANIZER_EMAIL } from '#lib/mocks/fixtures.js';
import { server, useMockApi } from '#lib/mocks/node.js';
import { mockStore } from '#lib/mocks/store.js';
import {
	AccountChanged,
	addEventMatch,
	correctEventMatch,
	findEventMatch,
	listEventMatches,
	voidEventMatch
} from './services.js';

useMockApi();

const LIST = `/api/v1/organizer/events/${LEAGUE}/matches`;
let api: Api;
let calls: string[];
/** Runs once an answer to a call under /api is in, before the app reads it. */
let afterAnswer: (() => void) | null;

function browserApi(): Api {
	const jar = new Map<string, string>();
	const withJar: typeof fetch = async (input, init) => {
		const request = new Request(input, init);
		const url = new URL(request.url);
		calls.push(`${request.method} ${url.pathname}${url.search}`);
		const response = await fetch(request);
		for (const line of response.headers.getSetCookie()) {
			const [pair] = line.split(';');
			const [name, ...value] = pair.split('=');
			jar.set(name.trim(), value.join('='));
		}
		const run = afterAnswer;
		afterAnswer = null;
		run?.();
		return response;
	};
	const getCookies = () => [...jar].map(([k, v]) => `${k}=${v}`).join('; ');
	return createApi({ baseUrl: 'http://localhost', fetch: withJar, getCookies });
}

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
	session.mfaEnrolled = true;
	calls.length = 0;
}

const otherAccountSignsIn = () => {
	afterAnswer = () => session.apply({ status: 'signed_in', email: 'someone-else@example.com' });
};

async function refusal(call: Promise<unknown>) {
	const error = await call.then(
		() => null,
		(e: unknown) => e
	);
	if (!isAppError(error)) throw new Error(`expected an AppError, got ${String(error)}`);
	return error;
}

const matchCode = (raw: string) => {
	const parsed = parseMatchCode(raw);
	if (!parsed.ok) throw new Error(`bad match code ${raw}`);
	return parsed.value;
};
const playerCode = (key: string) => {
	const parsed = parsePlayerCode(codeOf(key));
	if (!parsed.ok) throw new Error(`bad player ${key}`);
	return parsed.value;
};

const draft = (overrides: Partial<MatchInput> = {}): MatchInput => ({
	format: 'doubles',
	playedOn: '2026-11-20',
	teamA: [playerCode('tamsin'), playerCode('oren')],
	teamB: [playerCode('bea'), playerCode('kit')],
	games: [
		{ teamA: 11, teamB: 7 },
		{ teamA: 11, teamB: 9 }
	],
	...overrides
});

beforeEach(async () => {
	vi.useFakeTimers({ toFake: ['Date'], now: DURING });
	calls = [];
	afterAnswer = null;
	api = browserApi();
	session.reset();
	await signIn(adminWithTwoFactor());
});
afterEach(() => {
	reauthPrompt.settle(false);
	session.reset();
	vi.useRealTimers();
});

describe('listEventMatches', () => {
	it('reads one page of 20, with each results file', async () => {
		leagueMatch('AAAAAAAAAA1', { resultsFile: 'F-MOCK-0007' });
		const page = await listEventMatches(LEAGUE, 0, { api });
		expect(calls).toEqual([`GET ${LIST}?limit=20&offset=0`]);
		expect(page.count).toBe(3);
		expect(page.items.map((m) => [m.status, m.resultsFile])).toEqual([
			['confirmed', 'F-MOCK-0007'],
			['disputed', null],
			['confirmed', null]
		]);
	});

	it('reads the memberships again on a 404, and throws it', async () => {
		mockStore.removeMembership(ORGANIZER_EMAIL, 'G-K7MQ-2RD4');
		expect((await refusal(listEventMatches(LEAGUE, 0, { api }))).status).toBe(404);
		expect(calls).toContain('GET /api/v1/organizer/organizers');
	});

	it('drops the answer when another account signed in meanwhile', async () => {
		otherAccountSignsIn();
		await expect(listEventMatches(LEAGUE, 0, { api })).rejects.toBeInstanceOf(AccountChanged);
	});
});

describe('findEventMatch', () => {
	it('finds a match by its code, in any case and without hyphens', async () => {
		const loose = DISPUTED.toLowerCase().replaceAll('-', '');
		expect(await findEventMatch(LEAGUE, loose, { api })).toMatchObject({ code: DISPUTED });
		expect(calls).toEqual([`GET ${LIST}?limit=100&offset=0`]);
	});

	it('is null for a match the event does not have', async () => {
		expect(await findEventMatch(LEAGUE, 'M-0000-0000-0000', { api })).toBeNull();
	});

	it('reads at most 10 pages of 100', async () => {
		const page = await api.open.GET('/api/v1/organizer/events/{code}/matches', {
			params: { path: { code: LEAGUE } }
		});
		calls.length = 0;
		const items = Array.from({ length: 100 }, () => page.data!.items[0]);
		server.use(http.get(`*${LIST}`, () => HttpResponse.json({ items, count: 5000 })));
		expect(await findEventMatch(LEAGUE, 'M-0000-0000-0000', { api })).toBeNull();
		expect(calls).toHaveLength(10);
		expect(calls.at(-1)).toBe(`GET ${LIST}?limit=100&offset=900`);
	});
});

describe('addEventMatch', () => {
	it('adds the match, and says it is new', async () => {
		const { match, created } = await addEventMatch(LEAGUE, draft(), { api });
		expect(created).toBe(true);
		expect(match).toMatchObject({
			status: 'confirmed',
			playedOn: '2026-11-20',
			event: { code: LEAGUE }
		});
		expect(calls).toEqual([`POST ${LIST}`]);
	});

	it('says when it confirmed a match that was pending', async () => {
		const pending = leagueMatch('AAAAAAAAAA2', {
			status: 'pending',
			playedOn: '2026-11-20',
			teamA: [codeOf('tamsin'), codeOf('oren')],
			teamB: [codeOf('bea'), codeOf('kit')],
			games: [
				{ a: 11, b: 7 },
				{ a: 11, b: 9 }
			]
		});
		const { match, created } = await addEventMatch(LEAGUE, draft(), { api });
		expect(created).toBe(false);
		expect(match).toMatchObject({ code: pending.code, status: 'confirmed' });
	});

	it('sends nothing for a draft that breaks a score rule', async () => {
		const bad = draft({ games: [{ teamA: 11, teamB: 10 }] });
		const error = await refusal(addEventMatch(LEAGUE, bad, { api }));
		expect(error.kind).toBe('validation');
		expect(calls).toEqual([]);
	});
});

describe('correctEventMatch', () => {
	it('sends the reason and gives the correction', async () => {
		const old = leagueMatch('AAAAAAAAAA3');
		const corrected = await correctEventMatch(matchCode(old.code), draft(), 'Wrong players.', {
			api
		});
		expect(corrected.code).not.toBe(old.code);
		expect(corrected.status).toBe('confirmed');
		expect(mockStore.matchByCode(old.code)!.status).toBe('voided');
	});
});

describe('voidEventMatch', () => {
	it('gives the match back voided', async () => {
		const match = await voidEventMatch(matchCode(DISPUTED), 'Never played.', { api });
		expect(match).toMatchObject({ code: DISPUTED, status: 'voided' });
	});

	it('gives the refusal with its code', async () => {
		await voidEventMatch(matchCode(DISPUTED), 'Never played.', { api });
		const error = await refusal(voidEventMatch(matchCode(DISPUTED), 'Again.', { api }));
		expect(error).toMatchObject({ status: 409, kind: 'conflict', code: 'conflict' });
	});
});

const changes = [
	['addEventMatch', () => addEventMatch(LEAGUE, draft(), { api })],
	['correctEventMatch', () => correctEventMatch(matchCode(DISPUTED), draft(), 'Why.', { api })],
	['voidEventMatch', () => voidEventMatch(matchCode(DISPUTED), 'Why.', { api })]
] as const;

describe.each(changes)('%s', (_name, change) => {
	const posts = () => calls.filter((c) => c.startsWith('POST /api/v1/organizer'));

	it('asks for a code, not the password, when the two-factor step is old, then sends once more', async () => {
		mockStore.ageSteps();
		const sent = change();
		await vi.waitFor(() => expect(reauthPrompt.request?.methods).toEqual(['code']));
		await api.allauth.POST('/_allauth/{client}/v1/auth/2fa/reauthenticate', {
			params: allauthParams,
			body: { code: MOCK_TOTP_CODE }
		});
		reauthPrompt.settle(true);
		await sent;
		expect(posts()).toHaveLength(2);
	});

	it('throws ReauthCancelled on Cancel, with no second send', async () => {
		mockStore.ageSteps();
		const sent = change();
		await vi.waitFor(() => expect(reauthPrompt.request).not.toBeNull());
		reauthPrompt.settle(false);
		await expect(sent).rejects.toBeInstanceOf(ReauthCancelled);
		expect(posts()).toHaveLength(1);
	});

	it('reads the memberships again on a 404, and throws it', async () => {
		mockStore.removeMembership(ORGANIZER_EMAIL, 'G-K7MQ-2RD4');
		expect((await refusal(change())).status).toBe(404);
		expect(calls).toContain('GET /api/v1/organizer/organizers');
	});

	it('drops the answer, or the refusal, when another account signed in meanwhile', async () => {
		otherAccountSignsIn();
		await expect(change()).rejects.toBeInstanceOf(AccountChanged);
		await signIn(ORGANIZER_EMAIL);
		mockStore.removeMembership(ORGANIZER_EMAIL, 'G-K7MQ-2RD4');
		otherAccountSignsIn();
		await expect(change()).rejects.toBeInstanceOf(AccountChanged);
		expect(calls).not.toContain('GET /api/v1/organizer/organizers');
	});
});
