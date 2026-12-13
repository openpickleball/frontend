/**
 * A change of an Event's match and the member's own matches: `/matches/{code}` reads the match
 * cache, and the bell counts `needsYou`. Both hold only matches the member played in.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { allauthParams, api, isAppError } from '#lib/api/index.js';
import { parseMatchCode, parsePlayerCode, type MatchInput } from '#lib/domain/index.js';
import { loadAccountState, session } from '#lib/features/auth/index.js';
import { getMatch, matchCache, needsYou, ownerKey } from '#lib/features/matches/index.js';
import {
	DURING,
	LEAGUE,
	codeOf,
	leagueMatch,
	tamsinAsMember
} from '#lib/mocks/event-matches-testing.js';
import { LARKSPUR, MOCK_PASSWORD, MOCK_TOTP_CODE, VERIFIED_EMAIL } from '#lib/mocks/fixtures.js';
import { server, useMockApi } from '#lib/mocks/node.js';
import { mockStore, type MockMatch } from '#lib/mocks/store.js';
import { AccountChanged, addEventMatch, correctEventMatch, voidEventMatch } from './services.js';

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
/** More than 30 days ago, so its matches can't change. */
const closeLeague = () => {
	mockStore.state.events.find((event) => event.code === LEAGUE)!.endDate = '2026-11-02';
};
const counted = () => needsYou.matches.map((match) => match.code);

/** The bell's list is read, and the match's page was open, as before a change. */
async function opened(code: ReturnType<typeof hers>) {
	await needsYou.load();
	await getMatch(code);
	expect(matchCache.get(code)).toBeDefined();
}

const refused = (call: Promise<unknown>) =>
	call.then(
		() => null,
		(error: unknown) => (isAppError(error) ? error.code : error)
	);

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

describe('a match the member played in', () => {
	it('leaves the bell when it is voided, and its page starts voided', async () => {
		const code = hers();
		await opened(code);
		expect(counted()).toContain(code);
		await voidEventMatch(code, 'Never played.');
		expect(counted()).not.toContain(code);
		expect(matchCache.get(code)?.status).toBe('voided');
	});

	it('is replaced in the bell by a correction that waits for her', async () => {
		const code = hers();
		await opened(code);
		const before = needsYou.count;
		const corrected = await correctEventMatch(code, draft(), 'Wrong score.');
		expect(corrected.status).toBe('pending');
		expect(matchCache.get(code)).toBeUndefined();
		expect(matchCache.get(corrected.code)?.status).toBe('pending');
		await vi.waitFor(() => expect(counted()).toContain(corrected.code));
		expect(counted()).not.toContain(code);
		expect(needsYou.count).toBe(before);
	});

	it('leaves her cache and the bell when a correction leaves her out', async () => {
		const code = hers();
		await opened(code);
		const corrected = await correctEventMatch(code, draft(OTHERS), 'Wrong player.');
		expect(matchCache.get(code)).toBeUndefined();
		expect(matchCache.get(corrected.code)).toBeUndefined();
		expect(counted()).not.toContain(code);
		expect(counted()).not.toContain(corrected.code);
	});

	it('leaves the bell when an add confirms it', async () => {
		const code = hers({
			playedOn: '2026-11-20',
			games: [
				{ a: 11, b: 7 },
				{ a: 11, b: 9 }
			]
		});
		await opened(code);
		expect(counted()).toContain(code);
		const { match, created } = await addEventMatch(LEAGUE, draft());
		expect([match.code, created]).toEqual([code, false]);
		expect(counted()).not.toContain(code);
		expect(matchCache.get(code)?.status).toBe('confirmed');
	});

	it('leaves her cache and the bell on a 409, when another member already voided it', async () => {
		const code = hers();
		await opened(code);
		mockStore.matchByCode(code)!.status = 'voided';
		expect(await refused(voidEventMatch(code, 'Never played.'))).toBe('conflict');
		expect(matchCache.get(code)?.status).not.toBe('pending');
		expect(counted()).not.toContain(code);
	});

	it('leaves the bell on a 404, when it was disputed meanwhile', async () => {
		const code = hers();
		await opened(code);
		mockStore.matchByCode(code)!.status = 'disputed';
		expect(await refused(correctEventMatch(code, draft(), 'Wrong.'))).toBe('not_found');
		expect(matchCache.get(code)?.status).not.toBe('pending');
		expect(counted()).not.toContain(code);
	});

	it('still counts on a 404 that came from losing the membership', async () => {
		const code = hers();
		await opened(code);
		mockStore.removeMembership(VERIFIED_EMAIL, LARKSPUR);
		expect(await refused(voidEventMatch(code, 'Never played.'))).toBe('not_found');
		await vi.waitFor(() => expect(needsYou.status).toBe('ready'));
		expect(counted()).toContain(code);
	});

	it('keeps its old copy after a refusal that says nothing about it', async () => {
		const code = hers();
		await opened(code);
		closeLeague();
		expect(await refused(voidEventMatch(code, 'Never played.'))).toBe('change_window_closed');
		expect(matchCache.get(code)?.status).toBe('pending');
		expect(counted()).toContain(code);
	});
});

describe('a match the member did not play in', () => {
	it('is never kept with her own matches, whatever changed', async () => {
		await needsYou.load();
		const before = counted();
		const { match: added } = await addEventMatch(LEAGUE, draft(OTHERS));
		const corrected = await correctEventMatch(
			added.code,
			draft({ ...OTHERS, playedOn: '2026-11-21' }),
			'Wrong day.'
		);
		await voidEventMatch(corrected.code, 'Never played.');
		expect(matchCache.get(added.code)).toBeUndefined();
		expect(matchCache.get(corrected.code)).toBeUndefined();
		expect(counted()).toEqual(before);
	});
});

it('keeps nothing of an answer for an account that has left', async () => {
	const code = hers();
	const remember = vi.spyOn(matchCache, 'remember');
	server.events.on('response:mocked', ({ request }) => {
		if (request.url.endsWith('/void')) {
			session.apply({ status: 'signed_in', email: 'someone-else@example.com' });
		}
	});
	await expect(voidEventMatch(code, 'Never played.')).rejects.toBeInstanceOf(AccountChanged);
	expect(remember).not.toHaveBeenCalled();
	remember.mockRestore();
});

describe('an add refused because the organizer is in its trial', () => {
	const trial = (inTrial: boolean) => {
		const [membership] = mockStore.accountByEmail(VERIFIED_EMAIL)!.organizers!;
		membership.in_trial = inTrial;
	};
	let reads: number;
	beforeEach(() => {
		reads = 0;
		server.events.on('request:start', ({ request }) => {
			if (new URL(request.url).pathname === '/api/v1/organizer/organizers') reads++;
		});
	});

	it('reads the memberships again, once, so the pages know about the trial', async () => {
		trial(true);
		expect(await refused(addEventMatch(LEAGUE, draft()))).toBe('organizer_trial');
		expect(session.organizers?.[0].in_trial).toBe(true);
		expect(reads).toBe(1);
	});

	it('reads them for no other 409', async () => {
		await addEventMatch(LEAGUE, draft(OTHERS));
		expect(await refused(addEventMatch(LEAGUE, draft(OTHERS)))).toBe('duplicate_match');
		closeLeague();
		expect(await refused(addEventMatch(LEAGUE, draft()))).toBe('change_window_closed');
		expect(reads).toBe(0);
	});
});
