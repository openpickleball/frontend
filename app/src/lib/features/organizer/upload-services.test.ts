/**
 * An Event's uploads for its organizer (plan `uploaded-matches`), against the mocks through the
 * real client: the list, one upload, its matches, and the void of all of them. The void asks for a
 * two-factor step when the backend wants one, and an answer that got lost is looked up.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { allauthParams, createApi, isAppError, type Api } from '#lib/api/index.js';
import { ReauthCancelled, reauthPrompt, session } from '#lib/features/auth/index.js';
import { matchCache, needsYou, ownerKey } from '#lib/features/matches/index.js';
import {
	DAY_AFTER,
	DURING,
	LEAGUE,
	adminWithTwoFactor,
	leagueMatch,
	leagueUpload
} from '#lib/mocks/event-matches-testing.js';
import { MOCK_PASSWORD, MOCK_TOTP_CODE, ORGANIZER_EMAIL } from '#lib/mocks/fixtures.js';
import { useMockApi } from '#lib/mocks/node.js';
import { mockStore } from '#lib/mocks/store.js';
import { eventMatch, playedByMember } from './event-match-testing.js';
import {
	AccountChanged,
	findEventUpload,
	getUploadVoid,
	listEventUploads,
	listUploadMatches,
	noteUploadMatches,
	noteVoidedUpload,
	voidUpload
} from './services.js';

useMockApi();

const FILE = 'F-MOCK-0100';
const VOID = `/api/v1/organizer/results-files/${FILE}/void`;
let api: Api;
let calls: string[];
/** Runs once an answer to a call is in, before the app reads it. Throwing loses the answer. */
let afterAnswer: ((request: Request) => void) | null;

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
		run?.(request);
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

const loseAnswer = () => {
	afterAnswer = () => {
		throw new TypeError('Failed to fetch');
	};
};
/** As `afterAnswer`, for the send itself and not the read of the void's state before it. */
const afterPost = (run: () => void) => {
	const wait = (request: Request) => {
		if (request.method === 'POST') run();
		else afterAnswer = wait;
	};
	afterAnswer = wait;
};
const lost = () => {
	throw new TypeError('Failed to fetch');
};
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
const random = (n: number) => `B${String(n).padStart(10, '0')}`;
/** An upload of the league that recorded `count` matches. */
const upload = (count = 2, code = FILE) =>
	leagueUpload(
		code,
		Array.from({ length: count }, (_, n) => leagueMatch(random(n)))
	);
const send = () => voidUpload(FILE, 'The wrong file.', { api });
const posts = () => calls.filter((call) => call === `POST ${VOID}`);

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
	matchCache.reset();
	needsYou.reset();
	session.reset();
	vi.useRealTimers();
});

describe('listEventUploads', () => {
	it('reads one page of 20', async () => {
		upload();
		const page = await listEventUploads(LEAGUE, 0, { api });
		expect(page).toMatchObject({ count: 1, items: [{ code: FILE, recorded: 2 }] });
		expect(calls).toEqual([
			`GET /api/v1/organizer/events/${LEAGUE}/results-files?limit=20&offset=0`
		]);
	});

	it('reads the memberships again on a 404, and drops an answer for a gone account', async () => {
		mockStore.removeMembership(ORGANIZER_EMAIL, 'G-K7MQ-2RD4');
		expect((await refusal(listEventUploads(LEAGUE, 0, { api }))).status).toBe(404);
		expect(calls).toContain('GET /api/v1/organizer/organizers');
		otherAccountSignsIn();
		await expect(listEventUploads(LEAGUE, 0, { api })).rejects.toBeInstanceOf(AccountChanged);
	});
});

describe('findEventUpload', () => {
	it('finds an upload by a loose code on a later page, and gives null for none', async () => {
		upload();
		for (let n = 0; n < 100; n++) {
			leagueUpload(`F-LATER-${n}`, [], { createdAt: '2026-11-25T10:00:00Z' });
		}
		expect(await findEventUpload(LEAGUE, 'fmock0100', { api })).toMatchObject({ code: FILE });
		expect(calls).toHaveLength(2);
		expect(await findEventUpload(LEAGUE, 'F-NONE', { api })).toBeNull();
	});
});

describe('listUploadMatches', () => {
	it("reads every page, in the file's order", async () => {
		const file = upload(230);
		const matches = await listUploadMatches(LEAGUE, FILE, { api });
		expect(matches.map((match) => match.code)).toEqual(file.rows.map((row) => row.match));
		expect(calls).toHaveLength(3);
		expect(calls[2]).toContain(`limit=100&offset=200&results_file=${FILE}`);
	});

	it('reads 10 pages at most', async () => {
		upload(1000);
		expect(await listUploadMatches(LEAGUE, FILE, { api })).toHaveLength(1000);
		expect(calls).toHaveLength(10);
	});
});

describe('voidUpload', () => {
	it('gives the void that started, and its state after', async () => {
		upload();
		expect(await getUploadVoid(FILE, { api })).toBeNull();
		expect(await send()).toMatchObject({ status: 'running', total: 2, voided: 0 });
		expect(await getUploadVoid(FILE, { api })).toMatchObject({ voided: 1 });
	});

	it('asks for a code when the two-factor step is old, then sends once more', async () => {
		upload();
		mockStore.ageSteps();
		const sent = send();
		await vi.waitFor(() => expect(reauthPrompt.request?.methods).toEqual(['code']));
		await api.allauth.POST('/_allauth/{client}/v1/auth/2fa/reauthenticate', {
			params: allauthParams,
			body: { code: MOCK_TOTP_CODE }
		});
		reauthPrompt.settle(true);
		expect(await sent).toMatchObject({ status: 'running' });
		expect(posts()).toHaveLength(2);
	});

	it('throws ReauthCancelled on Cancel, with no second send', async () => {
		upload();
		mockStore.ageSteps();
		const sent = send();
		await vi.waitFor(() => expect(reauthPrompt.request).not.toBeNull());
		reauthPrompt.settle(false);
		await expect(sent).rejects.toBeInstanceOf(ReauthCancelled);
		expect(posts()).toHaveLength(1);
	});

	it('gives each refusal with its code, and reads the memberships again on a 404', async () => {
		upload();
		expect((await refusal(voidUpload('F-NONE', 'x', { api }))).status).toBe(404);
		expect(calls).toContain('GET /api/v1/organizer/organizers');
		await send();
		expect((await refusal(send())).code).toBe('conflict');
		vi.setSystemTime(DAY_AFTER);
		await signIn(ORGANIZER_EMAIL);
		expect((await refusal(send())).code).toBe('change_window_closed');
	});

	it('finds the void when its answer got lost, and sends nothing again', async () => {
		upload();
		afterPost(lost);
		expect(await send()).toMatchObject({ total: 2 });
		expect(posts()).toHaveLength(1);
	});

	it('throws when the answer got lost and the state is still the one from before', async () => {
		const file = upload();
		await send();
		await getUploadVoid(FILE, { api });
		await getUploadVoid(FILE, { api });
		calls.length = 0;
		// The send reaches a backend that doesn't start a void.
		afterAnswer = () => {
			file.event = 'E-GONE';
			afterPost(() => {
				file.event = LEAGUE;
				lost();
			});
		};
		expect((await refusal(send())).kind).toBe('network');
		expect(calls).toEqual([`GET ${VOID}`, `POST ${VOID}`, `GET ${VOID}`]);
	});

	it('throws the lost answer when the state cannot be read either', async () => {
		upload();
		afterPost(() => {
			loseAnswer();
			lost();
		});
		expect((await refusal(send())).kind).toBe('network');
	});

	it('sends nothing for another account that signed in during the read before it', async () => {
		upload();
		otherAccountSignsIn();
		await expect(send()).rejects.toBeInstanceOf(AccountChanged);
		expect(posts()).toEqual([]);
	});

	it.each([
		['the answer', () => {}],
		['a lost answer', lost]
	])('drops %s when another account signed in meanwhile', async (_, then) => {
		upload();
		afterPost(() => {
			session.apply({ status: 'signed_in', email: 'someone-else@example.com' });
			then();
		});
		await expect(send()).rejects.toBeInstanceOf(AccountChanged);
		expect(calls.at(-1)).toBe(`POST ${VOID}`);
	});
});

describe('noteVoidedUpload', () => {
	it("forgets the member's own copies, and reads the bell's list again", () => {
		const own = playedByMember();
		matchCache.setOwnerSource(() => ownerKey(session.email, own.teamB.players[0].code));
		const other = eventMatch({ code: 'M-OTHER' as typeof own.code });
		matchCache.remember(own);
		matchCache.remember(other);
		const refresh = vi.spyOn(needsYou, 'refresh').mockResolvedValue(undefined);
		noteVoidedUpload([own, other]);
		expect(matchCache.get(own.code)).toBeUndefined();
		expect(matchCache.get(other.code)).toBeDefined();
		expect(refresh).toHaveBeenCalledOnce();
		refresh.mockRestore();
	});
});

describe('noteUploadMatches', () => {
	const own = playedByMember();
	const voided = playedByMember({ status: 'voided' });

	it.each([
		['forgets a copy with another status', own, voided, true],
		['keeps a copy with the same status', voided, voided, false],
		['leaves a match alone that the member has no copy of', null, voided, false]
	])('%s, and reads the bell only then', (_, copy, fresh, changed) => {
		matchCache.setOwnerSource(() => ownerKey(session.email, own.teamB.players[0].code));
		if (copy) matchCache.remember(copy);
		const refresh = vi.spyOn(needsYou, 'refresh').mockResolvedValue(undefined);
		noteUploadMatches([fresh]);
		expect(matchCache.get(own.code) !== undefined).toBe(copy !== null && !changed);
		expect(refresh).toHaveBeenCalledTimes(changed ? 1 : 0);
		refresh.mockRestore();
	});
});
