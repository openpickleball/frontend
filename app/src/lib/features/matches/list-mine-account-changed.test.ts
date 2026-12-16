/**
 * The lists of the signed-in player's own matches cache every match on the page. A page that
 * lands after the account changed (A signed out, B signed in) must not put A's matches, or A's
 * holds, in B's cache, as `listOrganizerDisputes` already guards.
 */
import { delay, http } from 'msw';
import { beforeEach, describe, expect, it } from 'vitest';
import { allauthParams, createApi, type Api } from '#lib/api/index.js';
import { session } from '#lib/features/auth/index.js';
import { MATCHES, MOCK_PASSWORD, VERIFIED_EMAIL } from '#lib/mocks/fixtures.js';
import { server, useMockApi } from '#lib/mocks/node.js';
import { buildCode, type MatchCode } from '#lib/domain/index.js';
import { MatchCache } from './cache.svelte.js';
import {
	confirmMatch,
	disputeMatch,
	getMatch,
	listAwaitingConfirmation,
	listMatches,
	listMyDisputes,
	listMyHolds,
	listMyMatches,
	vouchForMatch,
	withdrawDispute
} from './services.js';
import { TAMSIN } from './testing.js';

useMockApi();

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
		body: { email: VERIFIED_EMAIL, password: MOCK_PASSWORD }
	});
	session.apply({ status: 'signed_in', email: VERIFIED_EMAIL });
	// The cache follows whoever is signed in now, as the app-wide one does.
	cache = new MatchCache(() => (session.email ? `${session.email}|${TAMSIN}` : null));
});

const WAITING_ON_ME = buildCode('match', '7QK2H9WD3NF') as MatchCode;
// An older match only Tamsin disputed.
const MY_DISPUTE = buildCode(
	'match',
	MATCHES.find(
		(m) =>
			m.status === 'disputed' &&
			m.decisions.every((d) => d.player === 'tamsin' && d.decision === 'dispute')
	)!.random
) as MatchCode;
const HELD = buildCode('match', 'H2ZA6TQN4CJ') as MatchCode;

/** While the request is on its way, A signs out and B signs in. The answer is still A's. */
function switchAccountsDuring(path: string, method: 'get' | 'post' = 'get') {
	server.use(
		http[method](`*${path}`, async () => {
			session.apply({ status: 'signed_out' });
			session.apply({ status: 'signed_in', email: 'b@example.com' });
			await delay(10);
			return undefined;
		})
	);
}

describe("a page that lands after the account changed stays out of B's cache", () => {
	it.each([
		[
			'listMatches',
			`/api/v1/players/${TAMSIN}/matches`,
			() => listMatches(TAMSIN, 0, { cache, api })
		],
		['listMyMatches', '/api/v1/me/matches', () => listMyMatches(['confirmed'], 0, { cache, api })],
		[
			'listAwaitingConfirmation',
			'/api/v1/me/matches/awaiting-confirmation',
			() => listAwaitingConfirmation(0, { cache, api })
		],
		['listMyDisputes', '/api/v1/me/matches/disputes', () => listMyDisputes(0, { cache, api })]
	] as const)('%s', async (_name, path, read) => {
		switchAccountsDuring(path);
		const page = await read();
		expect(page.items.length).toBeGreaterThan(0);
		for (const match of page.items) expect(cache.get(match.code)).toBeUndefined();
	});

	it('listMyHolds, its matches and its holds', async () => {
		switchAccountsDuring('/api/v1/me/matches/holds');
		const page = await listMyHolds(0, { cache, api });
		expect(page.items.length).toBeGreaterThan(0);
		for (const hold of page.items) {
			expect(cache.get(hold.match.code)).toBeUndefined();
			expect(cache.holdOf(hold.match.code)).toBeUndefined();
		}
	});
});

describe("a single-match answer that lands after the account changed stays out of B's cache", () => {
	it.each([
		['getMatch', WAITING_ON_ME, `/api/v1/matches/${WAITING_ON_ME}`, 'get', getMatch],
		[
			'confirmMatch',
			WAITING_ON_ME,
			`/api/v1/matches/${WAITING_ON_ME}/confirm`,
			'post',
			confirmMatch
		],
		[
			'disputeMatch',
			WAITING_ON_ME,
			`/api/v1/matches/${WAITING_ON_ME}/dispute`,
			'post',
			disputeMatch
		],
		[
			'withdrawDispute',
			MY_DISPUTE,
			`/api/v1/matches/${MY_DISPUTE}/withdraw-dispute`,
			'post',
			withdrawDispute
		],
		['vouchForMatch', HELD, `/api/v1/matches/${HELD}/vouch`, 'post', vouchForMatch]
	] as const)('%s', async (_name, code, path, method, act) => {
		switchAccountsDuring(path, method);
		const match = await act(code, { cache, api });
		expect(match.code).toBe(code);
		expect(cache.get(code)).toBeUndefined();
		expect(cache.holdOf(code)).toBeUndefined();
	});
});
