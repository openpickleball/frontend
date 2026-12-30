/**
 * The calls of a club's picture (frontend#993), against the mocks through the real client. The clubs
 * the app has follow each change, and nothing else about a club changes with it. Made-up clubs only.
 */
import { HttpResponse, http } from 'msw';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { allauthParams, createApi, isAppError, type Api } from '#lib/api/index.js';
import { loadAccountState, session, settledClubs, takeClub } from '#lib/features/auth/index.js';
import { AccountChanged } from '#lib/features/organizer/index.js';
import { findClub } from '#lib/mocks/clubs.js';
import {
	GRANTED_CLUB,
	MOCK_PASSWORD,
	MOCK_TOTP_CODE,
	TARNWICK_CLUB,
	WARDEN_EMAIL
} from '#lib/mocks/fixtures.js';
import { server, useMockApi } from '#lib/mocks/node.js';
import { mockStore } from '#lib/mocks/store.js';
import {
	UnclearPictureChange,
	removeClubPicture,
	reportClubPicture,
	uploadClubPicture
} from './picture-services.js';

useMockApi();

const PATH = `/api/v1/clubs/${GRANTED_CLUB}/picture`;
const FILE = new Blob([new Uint8Array(4)], { type: 'image/jpeg' });
const stored = () => findClub(mockStore, GRANTED_CLUB)!;
const shown = () => session.clubFor(GRANTED_CLUB)!;

/** Each call since the sign in, such as `GET /api/v1/clubs`. */
let calls: string[];
/** Runs once the next answer to a picture call is in, before the app reads it. Throwing loses it. */
let afterAnswer: (() => void) | null;
let api: Api;

beforeEach(async () => {
	calls = [];
	afterAnswer = null;
	const jar = new Map<string, string>();
	api = createApi({
		baseUrl: 'http://localhost',
		getCookies: () => [...jar].map(([name, value]) => `${name}=${value}`).join('; '),
		fetch: async (input, init) => {
			const request = new Request(input, init);
			const { pathname } = new URL(request.url);
			calls.push(`${request.method} ${pathname}`);
			const response = await fetch(request);
			for (const line of response.headers.getSetCookie()) {
				const [name, ...value] = line.split(';')[0].split('=');
				jar.set(name.trim(), value.join('='));
			}
			if (pathname === PATH) {
				const run = afterAnswer;
				afterAnswer = null;
				run?.();
			}
			return response;
		}
	});
	session.reset();
	const params = allauthParams;
	await api.allauth.POST('/_allauth/{client}/v1/auth/login', {
		params,
		body: { email: WARDEN_EMAIL, password: MOCK_PASSWORD }
	});
	await api.allauth.POST('/_allauth/{client}/v1/auth/2fa/authenticate', {
		params,
		body: { code: MOCK_TOTP_CODE }
	});
	session.apply({ status: 'signed_in', email: WARDEN_EMAIL });
	await loadAccountState({ api });
	await settledClubs({ api });
	calls.length = 0;
});
afterEach(() => session.reset());

const upload = () => uploadClubPicture(GRANTED_CLUB, FILE, { api });
const remove = () => removeClubPicture(GRANTED_CLUB, { api });
const changes = [
	['an upload', upload],
	['a removal', remove]
] as const;
const lose = () => {
	throw new TypeError('Failed to fetch');
};
const refuse = (status: number, code: string) =>
	server.use(
		http.all(`*${PATH}`, () => HttpResponse.json({ code, message: 'Refused.' }, { status }))
	);
const failure = (change: () => Promise<void>) =>
	change().then(
		() => null,
		(error: unknown) => error
	);

it('shows a new picture and a removal at once, with no other call', async () => {
	await upload();
	expect(shown().picture?.large).toMatch(new RegExp(`^${PATH}/.+/512$`));
	expect(stored().picture).toBeTruthy();
	await remove();
	expect(shown().picture).toBeNull();
	expect(stored().picture).toBeNull();
	expect(calls).toEqual([`POST ${PATH}`, `DELETE ${PATH}`]);
});

it.each(changes)('takes only the picture from %s, so a newer name stays', async (_, change) => {
	afterAnswer = () => takeClub({ ...shown(), name: 'A newer name', city: 'Saltmere' });
	await change();
	expect(shown()).toMatchObject({ name: 'A newer name', city: 'Saltmere' });
	expect(session.clubs?.map((club) => club.club)).toContain(TARNWICK_CLUB);
});

it.each(changes)(
	'adds no club the account is no admin of any more, after %s',
	async (_, change) => {
		afterAnswer = () => (session.clubs = []);
		await change();
		expect(session.clubs).toEqual([]);
	}
);

it.each(changes)('drops the answer to %s for another account', async (_, change) => {
	stored().picture = { version: 'x' };
	const before = [...session.clubs!];
	afterAnswer = () => {
		session.apply({ status: 'signed_in', email: 'someone-else@example.com' });
		session.clubs = before;
	};
	expect(await failure(change)).toBeInstanceOf(AccountChanged);
	expect(session.clubs).toEqual(before);
	expect(calls).toHaveLength(1);
});

describe('with no clear answer', () => {
	it('reads the clubs again, which decide what shows', async () => {
		afterAnswer = lose;
		const error = await failure(upload);
		expect(error).toBeInstanceOf(UnclearPictureChange);
		expect(error).toMatchObject({ kind: 'network', read: true });
		expect(calls).toEqual([`POST ${PATH}`, 'GET /api/v1/clubs']);
		expect(shown().picture).toBeTruthy();
		afterAnswer = lose;
		expect(await failure(remove)).toMatchObject({ read: true });
		expect(shown().picture).toBeNull();
	});

	it('says when the clubs could not be read either', async () => {
		server.use(http.get('*/api/v1/clubs', () => new HttpResponse(null, { status: 500 })));
		refuse(502, 'bad_gateway');
		expect(await failure(upload)).toMatchObject({ kind: 'server', status: 502, read: false });
	});

	it('takes a file that is too large as clear, though the app knows no kind for a 413', async () => {
		refuse(413, 'too_large');
		const error = await failure(upload);
		expect(error).not.toBeInstanceOf(UnclearPictureChange);
		expect(error).toMatchObject({ status: 413 });
	});

	it('takes a 503 to an upload as clear: nothing is kept then. Not one to a removal', async () => {
		refuse(503, 'unavailable');
		const error = await failure(upload);
		expect(error).not.toBeInstanceOf(UnclearPictureChange);
		expect(error).toMatchObject({ status: 503 });
		expect(calls).toHaveLength(1);
		expect(await failure(remove)).toBeInstanceOf(UnclearPictureChange);
	});
});

it.each([
	[404, 'not_found', true],
	[409, 'club_taken_down', true],
	[409, 'picture_upload_blocked', false],
	[422, 'invalid', false],
	[429, 'throttled', false]
])('after a %i %s, reads the clubs again: %s', async (status, code, reads) => {
	refuse(status, code);
	const error = await failure(upload);
	expect(isAppError(error) && error.status).toBe(status);
	expect(calls).toEqual([`POST ${PATH}`, ...(reads ? ['GET /api/v1/clubs'] : [])]);
});

it('sends one reason with a report', async () => {
	stored().picture = { version: 'x' };
	expect(await reportClubPicture(GRANTED_CLUB, 'shows_a_person', { api })).toMatchObject({
		club: GRANTED_CLUB,
		reason: 'shows_a_person'
	});
	const again = await failure(async () => {
		await reportClubPicture(GRANTED_CLUB, 'other', { api });
	});
	expect(again).toMatchObject({ code: 'picture_report_exists' });
});
