import { beforeEach, describe, expect, it } from 'vitest';
import { allauthParams, type Api } from '../api/client';
import { MOCK_PASSWORD, PLAYERS, VERIFIED_EMAIL } from './fixtures';
import { cookieJarApi, useMockApi } from './node';
import { mockStore } from './store';

// The partner and head-to-head mock endpoints, after the backend's visibility rules
// (`list_player_partner_stats`, `get_player_head_to_head`). Made-up players and records.

useMockApi();

const code = (key: string) => PLAYERS.find((p) => p.key === key)!.code;
const privatize = (key: string, setting: 'stats_visibility' | 'match_history_visibility') => {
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

		it("lists another player's partners, most matches first, the private item last", async () => {
			const { data, response } = await partnersOf(code('oren'));
			expect(response.status).toBe(200);
			expect(data).toEqual({
				code: code('oren'),
				partners: [
					{
						partner: { code: code('kit'), display_name: 'Kit Ashdown' },
						matches_played: 38,
						wins: 24,
						losses: 14
					},
					{
						partner: { code: code('tamsin'), display_name: 'Tamsin Vale' },
						matches_played: 8,
						wins: 5,
						losses: 3
					},
					{
						partner: { code: null, display_name: 'Private player' },
						matches_played: 2,
						wins: 1,
						losses: 1
					}
				]
			});
		});

		it('accepts the code in any case', async () => {
			expect((await partnersOf(code('oren').toLowerCase())).response.status).toBe(200);
		});

		it('always shows your own, even with your settings private', async () => {
			privatize('tamsin', 'stats_visibility');
			privatize('tamsin', 'match_history_visibility');
			const { data } = await partnersOf(code('tamsin'));
			expect(data?.partners.map((item) => item.partner.display_name)).toEqual([
				'Kit Ashdown',
				'Oren Quill',
				'Nell Brightwater',
				'Private player'
			]);
		});

		it('is an empty list for a player with no counted doubles match', async () => {
			expect((await partnersOf(code('idris'))).data).toEqual({ code: code('idris'), partners: [] });
		});

		it.each([
			['private stats', () => privatize('oren', 'stats_visibility')],
			['a private match history', () => privatize('oren', 'match_history_visibility')]
		])("is a 404 for another player's partners with %s", async (_, change) => {
			change();
			expect((await partnersOf(code('oren'))).response.status).toBe(404);
		});

		it.each([
			['an inactive account', () => code('saul')],
			['an unknown code', () => 'P-AAAA-AAAA'],
			['a player who keeps both private', () => code('nell')]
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
			expect(data).toEqual({
				code: code('tamsin'),
				opponent: { code: code('oren'), display_name: 'Oren Quill' },
				overall: { matches_played: 12, wins: 7, losses: 5 },
				singles: { matches_played: 0, wins: 0, losses: 0 },
				doubles: { matches_played: 12, wins: 7, losses: 5 }
			});
		});

		it("reads the other player's side with wins and losses swapped", async () => {
			const { data } = await headToHead(code('oren'), code('tamsin'));
			expect(data?.doubles).toEqual({ matches_played: 12, wins: 5, losses: 7 });
			expect(data?.opponent).toEqual({ code: code('tamsin'), display_name: 'Tamsin Vale' });
		});

		it('is all zeros for two players who never played each other', async () => {
			const { data } = await headToHead(code('tamsin'), code('idris'));
			const zero = { matches_played: 0, wins: 0, losses: 0 };
			expect(data).toMatchObject({ overall: zero, singles: zero, doubles: zero });
		});

		it("shows it to either player whatever the other's settings", async () => {
			const { response } = await headToHead(code('tamsin'), code('nell'));
			expect(response.status).toBe(200);
		});

		it.each([
			["the other player's private stats", () => privatize('bea', 'stats_visibility')],
			['your private match history', () => privatize('tamsin', 'match_history_visibility')]
		])('is still shown to you with %s', async (_, change) => {
			change();
			expect((await headToHead(code('tamsin'), code('bea'))).response.status).toBe(200);
		});

		it('shows two other players only when both keep their stats and matches shown', async () => {
			expect((await headToHead(code('oren'), code('kit'))).response.status).toBe(200);
			privatize('kit', 'match_history_visibility');
			expect((await headToHead(code('oren'), code('kit'))).response.status).toBe(404);
			expect((await headToHead(code('oren'), code('nell'))).response.status).toBe(404);
		});

		it.each([
			['an inactive opponent', () => [code('tamsin'), code('saul')]],
			['an inactive player', () => [code('saul'), code('tamsin')]],
			['an unknown opponent', () => [code('tamsin'), 'P-AAAA-AAAA']],
			['a player against themselves', () => [code('tamsin'), code('tamsin')]]
		])('is a 404 for %s', async (_, pair) => {
			const [player, opponent] = pair();
			expect((await headToHead(player, opponent)).response.status).toBe(404);
		});
	});
});
