import { beforeEach, describe, expect, it } from 'vitest';
import { allauthParams, type Api } from '../api/client';
import { ALPHABET, buildCode } from '../domain/codes';
import {
	MANY_MATCHES_PLAYER,
	MINOR_PLAYER,
	MOCK_PASSWORD,
	ORGANIZER_EMAIL,
	PLAYERS,
	SCORER_EMAIL,
	VERIFIED_EMAIL
} from './fixtures';
import { cookieJarApi, useMockApi } from './node';
import { mockStore } from './store';

// `view_as=signed_in` on the eight player reads, after the backend's `apps/players/preview.py` and
// its tests (ADR 0098). Made-up players.

useMockApi();

const code = (key: string) => PLAYERS.find((p) => p.key === key)!.code;
const TAMSIN = code('tamsin');

/** The eight reads, as a path under /api/v1/players/{code}. */
const READS = {
	profile: '',
	ratings: '/ratings',
	'rating history': '/rating-history',
	'highest ratings': '/peak-ratings',
	stats: '/stats',
	partners: '/stats/partners',
	'head-to-head': `/stats/head-to-head/${code('oren')}`,
	matches: '/matches'
};
type Read = keyof typeof READS;
const EVERY_READ = Object.keys(READS) as Read[];

const SETTINGS = {
	'all shown': {},
	'all private': {
		city_region_visibility: 'private',
		stats_visibility: 'private',
		gender_division_visibility: 'private',
		age_group_visibility: 'private',
		picture_visibility: 'private'
	},
	'division shown, stats hidden': { stats_visibility: 'private' },
	'division hidden, stats shown': { gender_division_visibility: 'private' }
} as const;
type Setting = keyof typeof SETTINGS;

let api: Api;

beforeEach(async () => {
	api = cookieJarApi();
	await api.initCsrf();
});

/** Sign in as `email`, in place of whoever was. */
async function as(email: string) {
	mockStore.state.session = null;
	const result = await api.allauth.POST('/_allauth/{client}/v1/auth/login', {
		params: allauthParams,
		body: { email, password: MOCK_PASSWORD }
	});
	expect(result.response.status).toBe(200);
}

async function get(path: string): Promise<{ status: number; body: unknown }> {
	const response = await fetch(`http://localhost/api/v1/players/${path}`);
	return { status: response.status, body: await response.json() };
}

const preview = (player: string, read: Read, query = '') =>
	get(`${player}${READS[read]}?view_as=signed_in${query}`);

function set(player: string, setting: Setting) {
	Object.assign(mockStore.playerByCode(player)!.privacy, SETTINGS[setting]);
}

const notOwn = {
	status: 422,
	body: {
		code: 'validation_error',
		message: 'The request is not valid.',
		errors: [
			{
				field: 'query.view_as',
				code: 'not_own_player',
				message: 'You can only preview your own player.'
			}
		]
	}
};

describe.each(EVERY_READ)('the %s read with view_as', (read) => {
	it.each(Object.keys(SETTINGS) as Setting[])(
		'is what another signed-in account gets, with %s',
		async (setting) => {
			set(TAMSIN, setting);
			await as(VERIFIED_EMAIL);
			const mine = await preview(TAMSIN, read);
			// One with a player, one with none.
			for (const other of [SCORER_EMAIL, ORGANIZER_EMAIL]) {
				await as(other);
				expect(mine).toEqual(await get(`${TAMSIN}${READS[read]}`));
			}
		}
	);

	it('is what another signed-in account gets, for a player aged 13 to 17', async () => {
		await as(MINOR_PLAYER.accountEmail);
		const mine = await preview(MINOR_PLAYER.code, read);
		await as(SCORER_EMAIL);
		expect(mine).toEqual(await get(`${MINOR_PLAYER.code}${READS[read]}`));
	});

	// Otherwise a mock that ignored `view_as` would pass the tests above.
	it("differs from the player's own view for some setting", async () => {
		const differs: boolean[] = [];
		await as(VERIFIED_EMAIL);
		for (const setting of Object.keys(SETTINGS) as Setting[]) {
			set(TAMSIN, setting);
			const own = await get(`${TAMSIN}${READS[read]}`);
			expect(own.status).toBe(200);
			differs.push(JSON.stringify(await preview(TAMSIN, read)) !== JSON.stringify(own));
		}
		expect(differs).toContain(true);
	});

	it('takes the own code in any form', async () => {
		await as(VERIFIED_EMAIL);
		const loose = TAMSIN.replaceAll('-', '').toLowerCase();
		const answer = await preview(loose, read);
		expect(answer.status).toBe(200);
		expect(answer).toEqual(await preview(TAMSIN, read));
	});

	it('refuses any other code alike, known or not, and every code with no player', async () => {
		await as(VERIFIED_EMAIL);
		expect(await preview(code('kit'), read)).toEqual(notOwn);
		expect(await preview(buildCode('player', ALPHABET[2].repeat(7)), read)).toEqual(notOwn);
		// An inactive player's code too, so the answer never tells.
		expect(await preview(code('saul'), read)).toEqual(notOwn);
		await as(ORGANIZER_EMAIL);
		expect(await preview(TAMSIN, read)).toEqual(notOwn);
	});

	it('answers a malformed code with the same 404', async () => {
		await as(VERIFIED_EMAIL);
		const plain = await get(`xyz${READS[read]}`);
		expect(plain.status).toBe(404);
		expect(await preview('xyz', read)).toEqual(plain);
	});

	it.each(['', 'bogus'])('refuses the value "%s"', async (value) => {
		await as(VERIFIED_EMAIL);
		const answer = await get(`${TAMSIN}${READS[read]}?view_as=${value}`);
		expect(answer).toMatchObject({
			status: 422,
			body: { errors: [{ field: 'query.view_as', code: 'invalid_choice' }] }
		});
	});

	it('needs a signed-in account', async () => {
		expect((await preview(TAMSIN, read)).status).toBe(401);
	});
});

describe('view_as', () => {
	it.each(['matches', 'rating history'] as const)('still pages the %s', async (read) => {
		await as(VERIFIED_EMAIL);
		const page = await preview(TAMSIN, read, '&limit=1&offset=1');
		await as(SCORER_EMAIL);
		const theirs = await get(`${TAMSIN}${READS[read]}?limit=1&offset=1`);
		expect(page).toEqual(theirs);
		expect((page.body as { items: unknown[] }).items).toHaveLength(1);
	});

	it("shows other players Tamsin's 19 confirmed matches, not her 28", async () => {
		await as(VERIFIED_EMAIL);
		expect((await get(`${TAMSIN}/matches`)).body).toMatchObject({ count: 28 });
		expect((await preview(TAMSIN, 'matches')).body).toMatchObject({ count: 19 });
	});

	it('is a 404 for a head-to-head the opponent keeps private, as for anyone else', async () => {
		mockStore.playerByCode(code('oren'))!.privacy.stats_visibility = 'private';
		await as(VERIFIED_EMAIL);
		expect((await get(`${TAMSIN}${READS['head-to-head']}`)).status).toBe(200);
		expect((await preview(TAMSIN, 'head-to-head')).status).toBe(404);
	});

	it('answers as nobody in the saved state', async () => {
		const before = mockStore.snapshot();
		mockStore.readViewer(VERIFIED_EMAIL, TAMSIN, 'signed_in');
		expect(mockStore.snapshot()).toBe(before);
	});
});

describe('the made-up player with more than a page of confirmed matches', () => {
	it('stays out of search and rankings', async () => {
		await as(VERIFIED_EMAIL);
		const matches = await get(`${MANY_MATCHES_PLAYER.code}/matches`);
		expect(matches.body).toMatchObject({ count: 25 });
		const found = await get(`search?q=${MANY_MATCHES_PLAYER.firstName}`);
		expect(found).toMatchObject({ status: 200, body: { items: [] } });
		expect((await get(`${MANY_MATCHES_PLAYER.code}/ratings`)).body).toMatchObject({ ratings: {} });
	});
});
