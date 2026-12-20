import { beforeEach, describe, expect, it } from 'vitest';
import { allauthParams, type Api } from '../api/client';
import { MOCK_PASSWORD, PLAYERS, VERIFIED_EMAIL } from './fixtures';
import { cookieJarApi, useMockApi } from './node';
import { mockStore } from './store';

// The partner and head-to-head mock endpoints, after the backend's visibility rules
// (`list_player_partner_stats`, `get_player_head_to_head`). The records come from the store's
// counted matches, so they agree with the feed. Made-up players.

useMockApi();

const code = (key: string) => PLAYERS.find((p) => p.key === key)!.code;
const privatize = (key: string, setting: 'stats_visibility') => {
	mockStore.playerByCode(code(key))!.privacy[setting] = 'private';
};

let api: Api;

async function signIn(email: string) {
	const result = await api.allauth.POST('/_allauth/{client}/v1/auth/login', {
		params: allauthParams,
		body: { email, password: MOCK_PASSWORD }
	});
	expect(result.response.status).toBe(200);
}

const partnersOf = (player: string) =>
	api.open.GET('/api/v1/players/{code}/stats/partners', { params: { path: { code: player } } });

const headToHead = (player: string, opponent: string) =>
	api.open.GET('/api/v1/players/{code}/stats/head-to-head/{opponent_code}', {
		params: { path: { code: player, opponent_code: opponent } }
	});

/**
 * The counted matches in a player's feed, as Tamsin sees it: confirmed, with no possible duplicate
 * hold. The feed sends no hold, so the store says which are held.
 */
async function feedOf(player: string) {
	const { data } = await api.open.GET('/api/v1/players/{code}/matches', {
		params: { path: { code: player }, query: { limit: 100, offset: 0 } }
	});
	const held = new Set(mockStore.state.matches.filter((m) => m.hold).map((m) => m.code));
	return (data?.items ?? []).filter((m) => m.status === 'confirmed' && !held.has(m.code));
}

beforeEach(async () => {
	api = cookieJarApi();
	await api.initCsrf();
});

describe('GET players/{code}/stats/partners', () => {
	it('needs a signed-in account', async () => {
		expect((await partnersOf(code('oren'))).response.status).toBe(401);
	});

	describe('signed in as Tamsin', () => {
		beforeEach(() => signIn(VERIFIED_EMAIL));

		it("lists another player's partners from the counted matches, most matches first", async () => {
			const { data, response } = await partnersOf(code('oren'));
			expect(response.status).toBe(200);
			// His two confirmed doubles matches with Tamsin count; the held one does not.
			expect(data).toEqual({
				code: code('oren'),
				partners: [
					{
						partner: { code: code('tamsin'), display_name: 'Tamsin Vale' },
						matches_played: 2,
						wins: 2,
						losses: 0
					},
					{
						partner: { code: code('nell'), display_name: 'Nell Brightwater' },
						matches_played: 2,
						wins: 1,
						losses: 1
					}
				]
			});
		});

		it('merges an inactive partner into one "Inactive player" item, last', async () => {
			const { data } = await partnersOf(code('idris'));
			expect(data?.partners).toEqual([
				// The same matches and wins: by code.
				{
					partner: { code: code('rosa'), display_name: 'Rosa Fenwick' },
					matches_played: 2,
					wins: 0,
					losses: 2
				},
				{
					partner: { code: code('kit'), display_name: 'Kit Ashdown' },
					matches_played: 2,
					wins: 0,
					losses: 2
				},
				{
					partner: { code: null, display_name: 'Inactive player' },
					matches_played: 1,
					wins: 1,
					losses: 0
				}
			]);
		});

		it('calls the merged item "Deleted player" when every merged account was deleted', async () => {
			mockStore.playerByCode(code('saul'))!.accountEmail = null;
			mockStore.playerByCode(code('rosa'))!.accountEmail = null;
			const { data } = await partnersOf(code('idris'));
			expect(data?.partners.at(-1)).toEqual({
				partner: { code: null, display_name: 'Deleted player' },
				matches_played: 3,
				wins: 1,
				losses: 2
			});
		});

		it('calls the merged item "Inactive player" when one was deleted and one is inactive', async () => {
			mockStore.playerByCode(code('rosa'))!.accountEmail = null;
			const { data } = await partnersOf(code('idris'));
			expect(data?.partners.at(-1)).toEqual({
				partner: { code: null, display_name: 'Inactive player' },
				matches_played: 3,
				wins: 1,
				losses: 2
			});
		});

		it('leaves out a match a possible duplicate hold keeps, until the hold ends', async () => {
			const held = mockStore.state.matches.find(
				(m) => m.hold && m.teamA.includes(code('tamsin')) && m.teamA.includes(code('oren'))
			)!;
			const before = (await partnersOf(code('oren'))).data?.partners[0];
			delete held.hold;
			const after = (await partnersOf(code('oren'))).data?.partners[0];
			expect(after?.matches_played).toBe((before?.matches_played ?? 0) + 1);
		});

		it('counts a tied match as played, and as neither a win nor a loss', async () => {
			// Seeded here only: the store is reset after each test. Their 15 Oct win, as a tie.
			const together = mockStore.state.matches.find(
				(m) =>
					m.status === 'confirmed' &&
					!m.hold &&
					m.playedOn === '2026-10-15' &&
					m.teamA.includes(code('tamsin')) &&
					m.teamA.includes(code('oren'))
			)!;
			together.games = [
				{ a: 11, b: 4 },
				{ a: 4, b: 11 }
			];
			const { data } = await partnersOf(code('oren'));
			expect(data?.partners[0]).toEqual({
				partner: { code: code('tamsin'), display_name: 'Tamsin Vale' },
				matches_played: 2,
				wins: 1,
				losses: 0
			});
		});

		it("agrees with your own feed's counted doubles matches", async () => {
			const feed = await feedOf(code('tamsin'));
			const { data } = await partnersOf(code('tamsin'));
			for (const item of data?.partners ?? []) {
				const together = feed.filter(
					(m) =>
						m.format !== 'singles' &&
						[m.team_a, m.team_b].some(
							(team) =>
								team.some((p) => p.code === code('tamsin')) &&
								team.some((p) => p.code === item.partner.code)
						)
				);
				expect(item.matches_played, item.partner.display_name).toBe(together.length);
			}
		});

		it('accepts the code in any case', async () => {
			expect((await partnersOf(code('oren').toLowerCase())).response.status).toBe(200);
		});

		it('always shows your own, even with your settings private', async () => {
			privatize('tamsin', 'stats_visibility');
			const { data } = await partnersOf(code('tamsin'));
			expect(data?.partners.map((item) => item.partner.display_name)).toEqual([
				'Rosa Fenwick',
				'Oren Quill',
				'Nell Brightwater',
				'Bea Marlowe',
				'Kit Ashdown'
			]);
		});

		it('is an empty list for a player with no counted doubles match', async () => {
			for (const match of mockStore.state.matches) {
				if (match.format !== 'singles' && [...match.teamA, ...match.teamB].includes(code('bea'))) {
					match.status = 'voided';
				}
			}
			expect((await partnersOf(code('bea'))).data).toEqual({ code: code('bea'), partners: [] });
		});

		it("is a 404 for another player's partners with private stats", async () => {
			privatize('oren', 'stats_visibility');
			expect((await partnersOf(code('oren'))).response.status).toBe(404);
		});

		it.each([
			['an inactive account', () => code('saul')],
			['an unknown code', () => 'P-AAAA-AAAA'],
			['a player who keeps the stats private', () => code('nell')]
		])('is a 404 for %s', async (_, player) => {
			expect((await partnersOf(player())).response.status).toBe(404);
		});
	});
});

describe('GET players/{code}/stats/head-to-head/{opponent_code}', () => {
	it('needs a signed-in account', async () => {
		expect((await headToHead(code('tamsin'), code('oren'))).response.status).toBe(401);
	});

	describe('signed in as Tamsin', () => {
		beforeEach(() => signIn(VERIFIED_EMAIL));

		it('reads your record against another player, from your side', async () => {
			const { data, response } = await headToHead(code('tamsin'), code('oren'));
			expect(response.status).toBe(200);
			// Oren's feed: a singles match Tamsin won, and doubles one each.
			expect(data).toEqual({
				code: code('tamsin'),
				opponent: { code: code('oren'), display_name: 'Oren Quill' },
				overall: { matches_played: 3, wins: 2, losses: 1 },
				singles: { matches_played: 1, wins: 1, losses: 0 },
				doubles: { matches_played: 2, wins: 1, losses: 1 }
			});
		});

		it('counts a tied match as played, and as neither a win nor a loss', async () => {
			// Seeded here only: the store is reset after each test. Their 22 Oct singles, as a tie.
			const singles = mockStore.state.matches.find(
				(m) =>
					m.status === 'confirmed' &&
					m.format === 'singles' &&
					[...m.teamA, ...m.teamB].includes(code('tamsin')) &&
					[...m.teamA, ...m.teamB].includes(code('oren'))
			)!;
			singles.games = [
				{ a: 11, b: 6 },
				{ a: 6, b: 11 }
			];
			const { data } = await headToHead(code('tamsin'), code('oren'));
			expect(data?.singles).toEqual({ matches_played: 1, wins: 0, losses: 0 });
			expect(data?.overall).toEqual({ matches_played: 3, wins: 1, losses: 1 });
		});

		it("reads the other player's side with wins and losses swapped", async () => {
			const { data } = await headToHead(code('oren'), code('tamsin'));
			expect(data?.singles).toEqual({ matches_played: 1, wins: 0, losses: 1 });
			expect(data?.opponent).toEqual({ code: code('tamsin'), display_name: 'Tamsin Vale' });
		});

		it('is zero records for the same code twice', async () => {
			const { data, response } = await headToHead(code('tamsin'), code('tamsin').toLowerCase());
			expect(response.status).toBe(200);
			const zero = { matches_played: 0, wins: 0, losses: 0 };
			expect(data).toMatchObject({ overall: zero, singles: zero, doubles: zero });
		});

		it.each(['oren', 'kit', 'nell', 'bea', 'rosa', 'idris'])(
			"agrees with your own feed's counted matches against %s",
			async (key) => {
				const feed = await feedOf(code('tamsin'));
				const against = feed.filter((m) => {
					const mine = m.team_a.some((p) => p.code === code('tamsin')) ? m.team_a : m.team_b;
					const theirs = mine === m.team_a ? m.team_b : m.team_a;
					return theirs.some((p) => p.code === code(key));
				});
				const tally = (list: typeof against) => {
					let wins = 0;
					let losses = 0;
					for (const m of list) {
						const a = m.team_a.some((p) => p.code === code('tamsin'));
						const won = m.games.filter((g) =>
							a ? g.team_a > g.team_b : g.team_b > g.team_a
						).length;
						const lost = m.games.filter((g) =>
							a ? g.team_b > g.team_a : g.team_a > g.team_b
						).length;
						if (won > lost) wins++;
						if (won < lost) losses++;
					}
					return { matches_played: list.length, wins, losses };
				};
				const { data } = await headToHead(code('tamsin'), code(key));
				expect(data?.overall).toEqual(tally(against));
				expect(data?.singles).toEqual(tally(against.filter((m) => m.format === 'singles')));
				expect(data?.doubles).toEqual(tally(against.filter((m) => m.format !== 'singles')));
			}
		);

		it("shows it to either player whatever the other's settings", async () => {
			const { response } = await headToHead(code('tamsin'), code('nell'));
			expect(response.status).toBe(200);
		});

		it("is still shown to you with the other player's private stats", async () => {
			privatize('bea', 'stats_visibility');
			expect((await headToHead(code('tamsin'), code('bea'))).response.status).toBe(200);
		});

		it('shows two other players only while both keep their stats shown', async () => {
			expect((await headToHead(code('oren'), code('kit'))).response.status).toBe(200);
			privatize('kit', 'stats_visibility');
			expect((await headToHead(code('oren'), code('kit'))).response.status).toBe(404);
			expect((await headToHead(code('oren'), code('nell'))).response.status).toBe(404);
		});

		it.each([
			['an inactive opponent', () => [code('tamsin'), code('saul')]],
			['an inactive player', () => [code('saul'), code('tamsin')]],
			['an unknown opponent', () => [code('tamsin'), 'P-AAAA-AAAA']]
		])('is a 404 for %s', async (_, pair) => {
			const [player, opponent] = pair();
			expect((await headToHead(player, opponent)).response.status).toBe(404);
		});
	});
});
