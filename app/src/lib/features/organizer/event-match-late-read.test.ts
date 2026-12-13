/**
 * A read of the bell's list that was on its way when an organizer changed the match. Its answer is
 * from before the change, so nothing of it may come back: not in the bell, and not in the match
 * cache, which `/matches/{code}` starts from.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { allauthParams, api } from '#lib/api/index.js';
import { parseMatchCode, parsePlayerCode, type MatchInput } from '#lib/domain/index.js';
import { loadAccountState, session } from '#lib/features/auth/index.js';
import { matchCache, needsYou, ownerKey } from '#lib/features/matches/index.js';
import { DURING, codeOf, leagueMatch, tamsinAsMember } from '#lib/mocks/event-matches-testing.js';
import { MOCK_PASSWORD, MOCK_TOTP_CODE, VERIFIED_EMAIL } from '#lib/mocks/fixtures.js';
import { server, useMockApi } from '#lib/mocks/node.js';
import type { MockMatch } from '#lib/mocks/store.js';
import { correctEventMatch, voidEventMatch } from './services.js';

// The app-wide client, against the mocks with a cookie jar, as in a browser.
vi.mock('#lib/api/index.js', async (importOriginal) => ({
	...(await importOriginal<Record<string, unknown>>()),
	api: (await import('#lib/mocks/node.js')).cookieJarApi()
}));

useMockApi();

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

/** A league match Tamsin, the member, played in, which waits for her team. */
const hers = (overrides: Partial<MockMatch> = {}) =>
	matchCode(
		leagueMatch('AAAAAAAAAA1', {
			status: 'pending',
			teamA: [codeOf('tamsin'), codeOf('oren')],
			teamB: [codeOf('bea'), codeOf('kit')],
			...overrides
		}).code
	);
const counted = () => needsYou.matches.map((match) => match.code);

beforeEach(async () => {
	vi.useFakeTimers({ toFake: ['Date'], now: DURING });
	matchCache.setOwnerSource(() => ownerKey(session.email, playerCode('tamsin')));
	tamsinAsMember();
	await api.allauth.POST('/_allauth/{client}/v1/auth/login', {
		params: allauthParams,
		body: { email: VERIFIED_EMAIL, password: MOCK_PASSWORD }
	});
	await api.allauth.POST('/_allauth/{client}/v1/auth/2fa/authenticate', {
		params: allauthParams,
		body: { code: MOCK_TOTP_CODE }
	});
	session.apply({ status: 'signed_in', email: VERIFIED_EMAIL });
	await loadAccountState();
});
afterEach(() => {
	server.events.removeAllListeners();
	matchCache.reset();
	needsYou.reset();
	session.reset();
	vi.useRealTimers();
});

/** Each read of the bell's list from now on, oldest first: the API has answered, the app waits. */
function holdReads() {
	const reads: { lands: () => void; fails: () => void }[] = [];
	const real = api.open.GET.bind(api.open) as (...args: unknown[]) => Promise<unknown>;
	const held = async (...args: unknown[]) => {
		const answer = await real(...args);
		if (args[0] !== '/api/v1/me/matches') return answer;
		return new Promise((resolve, reject) =>
			reads.push({ lands: () => resolve(answer), fails: () => reject(new TypeError('offline')) })
		);
	};
	vi.spyOn(api.open, 'GET').mockImplementation(held as typeof api.open.GET);
	return reads;
}
const settle = () => new Promise((resolve) => setTimeout(resolve, 20));

const CHANGES = [
	['voided', (code: ReturnType<typeof hers>) => voidEventMatch(code, 'Never played.')],
	['corrected', (code: ReturnType<typeof hers>) => correctEventMatch(code, draft(), 'Wrong score.')]
] as const;

describe.each(CHANGES)('a match that was %s while the list was read', (_how, change) => {
	afterEach(() => vi.restoreAllMocks());

	/** The bell counts the match, a read of the list is on its way, and then the match changes. */
	async function changedDuringRead() {
		const code = hers();
		await needsYou.load();
		expect(counted()).toContain(code);
		const reads = holdReads();
		void needsYou.load();
		await vi.waitFor(() => expect(reads).toHaveLength(1));
		const after = await change(code);
		await vi.waitFor(() => expect(reads).toHaveLength(2));
		const stands = () => {
			expect(matchCache.get(code)?.status).not.toBe('pending');
			expect(counted()).not.toContain(code);
			expect(matchCache.get(after.code)?.status).toBe(after.status);
		};
		stands();
		return { reads, stands };
	}

	it('does not come back when the old read lands before the new one', async () => {
		const { reads, stands } = await changedDuringRead();
		reads[0].lands();
		await settle();
		stands();
		reads[1].lands();
		await vi.waitFor(() => expect(needsYou.status).toBe('ready'));
		stands();
	});

	it('does not come back when the old read lands after the new one', async () => {
		const { reads, stands } = await changedDuringRead();
		reads[1].lands();
		await vi.waitFor(() => expect(needsYou.status).toBe('ready'));
		reads[0].lands();
		await settle();
		stands();
	});

	it('does not come back when the old read lands and the new one fails', async () => {
		const { reads, stands } = await changedDuringRead();
		reads[0].lands();
		await settle();
		reads[1].fails();
		await vi.waitFor(() => expect(needsYou.status).toBe('error'));
		stands();
	});
});
