/**
 * A correction that leaves the member out. It voids a match the member played in, and that can end
 * the hold on another one of the member's matches, so the bell's list is read again.
 */
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { allauthParams, api } from '#lib/api/index.js';
import { parseMatchCode, parsePlayerCode, type MatchInput } from '#lib/domain/index.js';
import { loadAccountState, session } from '#lib/features/auth/index.js';
import { matchCache, needsYou, ownerKey } from '#lib/features/matches/index.js';
import {
	DURING,
	LEAGUE,
	codeOf,
	leagueMatch,
	tamsinAsMember
} from '#lib/mocks/event-matches-testing.js';
import { MOCK_PASSWORD, MOCK_TOTP_CODE, VERIFIED_EMAIL } from '#lib/mocks/fixtures.js';
import { server, useMockApi } from '#lib/mocks/node.js';
import type { MockMatch } from '#lib/mocks/store.js';
import { addEventMatch, correctEventMatch, voidEventMatch } from './services.js';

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
const OTHERS = { teamA: [playerCode('nell'), playerCode('oren')] };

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

it('reads the list again, for a match the correction let go', async () => {
	const code = hers();
	await needsYou.load();
	expect(counted()).toContain(code);
	// The mock links no holds between matches, so the freed match is put there by hand.
	const freed = matchCode(
		leagueMatch('BBBBBBBBBB2', {
			status: 'pending',
			teamA: [codeOf('tamsin'), codeOf('nell')],
			teamB: [codeOf('bea'), codeOf('kit')]
		}).code
	);
	const corrected = await correctEventMatch(code, draft(OTHERS), 'Wrong player.');
	expect(corrected.viewerSide).toBeNull();
	await vi.waitFor(() => expect(counted()).toContain(freed));
	expect(counted()).not.toContain(code);
	expect(counted()).not.toContain(corrected.code);
	expect(matchCache.get(corrected.code)).toBeUndefined();
});

it('reads nothing when the member did not play in a match that is added or voided', async () => {
	await needsYou.load();
	const read = vi.spyOn(needsYou, 'load');
	const { match } = await addEventMatch(LEAGUE, draft(OTHERS));
	await voidEventMatch(match.code, 'Never played.');
	expect(read).not.toHaveBeenCalled();
	read.mockRestore();
});
