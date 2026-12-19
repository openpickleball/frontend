/**
 * `listOrganizerHolds`: the held Event matches a member did not play in, from the whole of
 * `GET me/matches/holds`, 20 at a time (plan `organizer-held-matches`, criteria 2 and 4).
 */
import { HttpResponse, http } from 'msw';
import { beforeEach, describe, expect, it } from 'vitest';
import { allauthParams, createApi, type Api, type OpenComponents } from '#lib/api/index.js';
import { buildCode, type MatchCode } from '#lib/domain/index.js';
import { session } from '#lib/features/auth/index.js';
import { EVENT_MATCH, MANAGER_EMAIL, MOCK_PASSWORD, MOCK_TOTP_CODE } from '#lib/mocks/fixtures.js';
import { server, useMockApi } from '#lib/mocks/node.js';
import { mockStore } from '#lib/mocks/store.js';
import { MatchCache } from './cache.svelte.js';
import { listOrganizerHolds } from './services.js';
import { KIT } from './testing.js';

useMockApi();

type HoldOut = OpenComponents['schemas']['HoldOut'];

const CODE = buildCode('match', EVENT_MATCH) as MatchCode;

/** The real client with a cookie jar, as a browser has. */
function browserApi(): Api {
	const jar = new Map<string, string>();
	const fetchWithJar: typeof fetch = async (input, init) => {
		const response = await fetch(input, init);
		for (const line of response.headers.getSetCookie()) {
			const [pair] = line.split(';');
			const [name, ...value] = pair.split('=');
			jar.set(name.trim(), value.join('='));
		}
		return response;
	};
	const getCookies = () => [...jar].map(([k, v]) => `${k}=${v}`).join('; ');
	return createApi({ baseUrl: 'http://localhost', fetch: fetchWithJar, getCookies });
}

let api: Api;
let cache: MatchCache;

beforeEach(async () => {
	session.reset();
	api = browserApi();
	await api.allauth.POST('/_allauth/{client}/v1/auth/login', {
		params: allauthParams,
		body: { email: MANAGER_EMAIL, password: MOCK_PASSWORD }
	});
	await api.allauth.POST('/_allauth/{client}/v1/auth/2fa/authenticate', {
		params: allauthParams,
		body: { code: MOCK_TOTP_CODE }
	});
	session.apply({ status: 'signed_in', email: MANAGER_EMAIL });
	session.organizers = structuredClone(mockStore.accountByEmail(MANAGER_EMAIL)?.organizers ?? []);
	session.mfaEnrolled = true;
	cache = new MatchCache(() => (session.email ? `${session.email}|${KIT}` : null));
});

const ALPHABET = '23456789ABCDEFGHJKMNPQRSTVWXYZ';

/** A made-up hold of an Event match nobody here played in, unless changed. */
function hold(n: number, changes: Partial<HoldOut['match']> = {}): HoldOut {
	const match = mockStore.matchOut(mockStore.matchByCode(CODE)!, MANAGER_EMAIL);
	const digits = ALPHABET[Math.floor(n / 30)] + ALPHABET[n % 30];
	return {
		match: { ...match, code: buildCode('match', `7QK2H9WD3${digits}`), ...changes },
		vouched: false
	};
}

/** The backend's whole list, paged as it pages. Gives the offsets it was asked for. */
function backendHolds(all: HoldOut[], onread: () => void = () => {}): number[] {
	const offsets: number[] = [];
	server.use(
		http.get('*/api/v1/me/matches/holds', ({ request }) => {
			const query = new URL(request.url).searchParams;
			const offset = Number(query.get('offset'));
			offsets.push(offset);
			onread();
			const items = all.slice(offset, offset + Number(query.get('limit')));
			return HttpResponse.json({ items, count: all.length });
		})
	);
	return offsets;
}

const codes = (items: readonly { code: string }[]) => items.map((m) => m.code);

describe('listOrganizerHolds', () => {
	it('lists a held Event match from the mock API, and caches its hold', async () => {
		mockStore.matchByCode(CODE)!.hold = { vouched: ['organizer'], otherVouched: false };
		const page = await listOrganizerHolds(0, { cache, api });
		expect(codes(page.items)).toEqual([CODE]);
		expect(page.count).toBe(1);
		expect(cache.holdOf(CODE)).toEqual({ vouched: true });
	});

	it("leaves out the member's own matches and those with no Event, also from the count", async () => {
		backendHolds([hold(0), hold(1, { my_team: 'A' }), hold(2, { event: null }), hold(3)]);
		const page = await listOrganizerHolds(0, { cache, api });
		expect(codes(page.items)).toEqual([hold(0).match.code, hold(3).match.code]);
		expect(page.count).toBe(2);
	});

	it('gives 20 at a time out of every backend page, with the same count on each', async () => {
		// Every other match of the first backend page is the member's own.
		const all = Array.from({ length: 130 }, (_, i) =>
			hold(i, i < 100 && i % 2 === 1 ? { my_team: 'A' } : {})
		);
		const kept = all.filter((h) => h.match.my_team === null).map((h) => h.match.code);
		const offsets = backendHolds(all);
		const first = await listOrganizerHolds(0, { cache, api });
		expect(offsets).toEqual([0, 100]);
		expect(codes(first.items)).toEqual(kept.slice(0, 20));
		expect(first.count).toBe(80);
		const last = await listOrganizerHolds(60, { cache, api });
		expect(codes(last.items)).toEqual(kept.slice(60));
		expect(last.count).toBe(80);
	});

	it('lists a match once when the backend pages repeat it', async () => {
		const all = Array.from({ length: 101 }, (_, i) => hold(i === 100 ? 99 : i));
		backendHolds(all);
		const page = await listOrganizerHolds(80, { cache, api });
		expect(page.count).toBe(100);
		expect(new Set(codes(page.items)).size).toBe(20);
	});

	it('stops after 10 pages when the count is wrong', async () => {
		let reads = 0;
		server.use(
			http.get('*/api/v1/me/matches/holds', () => {
				reads += 1;
				return HttpResponse.json({ items: [hold(0)], count: 1_000_000 });
			})
		);
		expect((await listOrganizerHolds(0, { cache, api })).count).toBe(1);
		expect(reads).toBe(10);
	});

	it('asks nothing and is empty with two-factor off, or for no member', async () => {
		const offsets = backendHolds([hold(0)]);
		session.mfaEnrolled = false;
		expect(await listOrganizerHolds(0, { cache, api })).toEqual({ items: [], count: 0 });
		session.mfaEnrolled = true;
		session.organizers = [];
		expect(await listOrganizerHolds(0, { cache, api })).toEqual({ items: [], count: 0 });
		expect(offsets).toEqual([]);
	});

	it('reads no further, lists nothing and caches nothing once another account signed in', async () => {
		const all = Array.from({ length: 130 }, (_, i) => hold(i));
		const offsets = backendHolds(all, () => {
			session.apply({ status: 'signed_out' });
			session.apply({ status: 'signed_in', email: 'b@example.com' });
		});
		expect(await listOrganizerHolds(0, { cache, api })).toEqual({ items: [], count: 0 });
		expect(offsets).toEqual([0]);
		expect(cache.holdOf(all[0].match.code as MatchCode)).toBeUndefined();
	});

	it('throws when a page fails', async () => {
		server.use(http.get('*/api/v1/me/matches/holds', () => HttpResponse.error()));
		await expect(listOrganizerHolds(0, { cache, api })).rejects.toMatchObject({ kind: 'network' });
	});
});
