/**
 * The win-by margin and the score cap in the record form's state, its draft and its requests
 * (frontend#571). Made-up players.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { allauthParams, type Api } from '#lib/api/index.js';
import {
	buildCode,
	parsePlayerCode,
	type Match,
	type MatchCode,
	type MatchInput,
	type PlayerCode
} from '#lib/domain/index.js';
import {
	EVENT_MATCH,
	MANAGER_EMAIL,
	MOCK_PASSWORD,
	MOCK_TOTP_CODE,
	PLAYERS,
	VERIFIED_EMAIL
} from '#lib/mocks/fixtures.js';
import { cookieJarApi, server, useMockApi } from '#lib/mocks/node.js';
import { correctionDraft, createDraftStore, draftKey, isBlank, parseDraft } from './draft.js';
import { RecordForm } from './form.svelte.js';
import { correctDisputedMatch, correctMatch, queueMatch, submitMatch } from './service.js';

useMockApi();
beforeEach(() => {
	vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-12T12:00:00Z') });
});
afterEach(() => {
	vi.useRealTimers();
});

function codeOf(key: string): PlayerCode {
	const parsed = parsePlayerCode(PLAYERS.find((p) => p.key === key)!.code);
	if (!parsed.ok) throw new Error('bad fixture code');
	return parsed.value;
}
const tamsin = codeOf('tamsin');

/** A draft as an app from before the two settings kept it. */
const olderDraft = {
	format: 'singles',
	playedOn: '2026-12-01',
	gameTarget: 11,
	scoringType: 'side_out',
	partner: { code: null, name: '' },
	opponents: [
		{ code: codeOf('kit'), name: 'Kit Ashdown' },
		{ code: null, name: '' }
	],
	games: [{ a: '15', b: '14' }]
};

describe('a draft with a win-by and a cap', () => {
	it('keeps both through the store and back into a form', () => {
		const items = new Map<string, string>();
		const store = createDraftStore(() => ({
			getItem: (key) => items.get(key) ?? null,
			setItem: (key, value) => void items.set(key, value),
			removeItem: (key) => void items.delete(key)
		}));
		const form = new RecordForm(tamsin);
		form.winBy = 1;
		form.scoreCap = '15';
		store.write(tamsin, form.draft);

		const next = new RecordForm(tamsin);
		next.restore(store.read(tamsin)!);
		expect([next.winBy, next.scoreCap]).toEqual([1, '15']);
	});

	it('reads an older draft as win by 2 and no cap', () => {
		const items = new Map([[draftKey(tamsin), JSON.stringify(olderDraft)]]);
		const store = createDraftStore(() => ({
			getItem: (key) => items.get(key) ?? null,
			setItem: () => {},
			removeItem: () => {}
		}));
		expect(store.read(tamsin)).toEqual({ ...olderDraft, winBy: 2, scoreCap: '' });
	});

	it('refuses a stored value that is neither', () => {
		const good = { ...olderDraft, winBy: 1, scoreCap: '15' };
		expect(parseDraft(good)).toEqual(good);
		expect(parseDraft({ ...good, winBy: 3 })).toBeNull();
		expect(parseDraft({ ...good, scoreCap: 15 })).toBeNull();
	});

	it('is not blank once either is set', () => {
		const form = new RecordForm(tamsin);
		expect(isBlank(form.draft, form.playedOn)).toBe(true);
		form.winBy = 1;
		expect(isBlank(form.draft, form.playedOn)).toBe(false);
		form.winBy = 2;
		form.scoreCap = '15';
		expect(isBlank(form.draft, form.playedOn)).toBe(false);
	});
});

describe('RecordForm with a win-by and a cap', () => {
	function filled() {
		const form = new RecordForm(tamsin);
		form.restore(parseDraft(olderDraft)!);
		return form;
	}

	it('sends win by 2 and no cap unless the player sets them', () => {
		expect(filled().input).toMatchObject({ winBy: 2, scoreCap: null });
	});

	it('turns the cap text into a number', () => {
		const form = filled();
		form.scoreCap = ' 15 ';
		form.submitted = true;
		expect(form.input.scoreCap).toBe(15);
		expect(form.summary).toEqual([]);
	});

	it.each(['11', '0', '-5', '15.5', 'x'])('refuses a cap of "%s" to 11 on its field', (text) => {
		const form = filled();
		form.games = [{ a: '11', b: '5' }];
		form.scoreCap = text;
		form.submitted = true;
		expect(form.summary).toEqual([
			{
				key: 'score_cap',
				message: 'Enter a score cap above the game target, or none.',
				target: 'score-cap'
			}
		]);
	});

	it('lists both settings in page order, between the players and the games', () => {
		const form = filled();
		form.showServerErrors({
			'games.0': ['Game 1 is not right.'],
			score_cap: ['The cap is not right.'],
			win_by: ['The win-by is not right.'],
			'team_b.0': ['No player has this OPEN Code.']
		});
		expect(form.summary.map((entry) => [entry.key, entry.target])).toEqual([
			['team_b.0', 'opponent-0'],
			['win_by', 'win-by'],
			['score_cap', 'score-cap'],
			['games.0', 'game-0-a']
		]);
	});

	it("drops a server error once its own setting changes, and keeps the other's", () => {
		const form = filled();
		form.games = [{ a: '11', b: '5' }];
		form.scoreCap = '15';
		form.showServerErrors({
			win_by: ['The win-by is not right.'],
			score_cap: ['The cap is not right.']
		});
		expect(Object.keys(form.serverErrors)).toEqual(['win_by', 'score_cap']);
		form.scoreCap = '17';
		expect(Object.keys(form.serverErrors)).toEqual(['win_by']);
		form.winBy = 1;
		expect(form.serverErrors).toEqual({});
	});
});

describe('correctionDraft with a win-by and a cap', () => {
	const match: Match = {
		code: buildCode('match', '7QK2H9WD3NF') as MatchCode,
		status: 'disputed',
		format: 'singles',
		playedOn: '2026-11-14',
		bestOf: 1,
		scoringType: 'rally',
		gameTarget: 11,
		winBy: 1,
		scoreCap: 15,
		teamA: { side: 'a', players: [{ code: tamsin, displayName: 'Tamsin Vale' }] },
		teamB: { side: 'b', players: [{ code: codeOf('kit'), displayName: 'Kit Ashdown' }] },
		games: [{ number: 1, teamA: 15, teamB: 14 }],
		viewerSide: 'a',
		viewerDecision: 'dispute',
		canDispute: false,
		canWithdrawDispute: true,
		confirmedBySide: { a: false, b: true },
		createdAt: '2026-11-14T18:00:00Z',
		event: null,
		club: null,
		sentByApp: null,
		anotherMatch: false,
		voidDispute: null,
		viewerState: 'disputed'
	};

	it("starts from the match's own", () => {
		expect(correctionDraft(match, tamsin)).toMatchObject({ winBy: 1, scoreCap: '15' });
		expect(correctionDraft({ ...match, winBy: 2, scoreCap: null }, tamsin)).toMatchObject({
			winBy: 2,
			scoreCap: ''
		});
	});

	it('keeps a cap longer than the field takes', () => {
		const form = new RecordForm(tamsin, { correcting: true });
		form.restore(correctionDraft({ ...match, scoreCap: 1000 }, tamsin)!);
		expect(form.input.scoreCap).toBe(1000);
	});
});

describe('the requests', () => {
	let api: Api;
	/** Every match body sent, in order. */
	let bodies: Record<string, unknown>[];

	async function signIn(email: string) {
		await api.initCsrf();
		const login = await api.allauth.POST('/_allauth/{client}/v1/auth/login', {
			params: allauthParams,
			body: { email, password: MOCK_PASSWORD }
		});
		return login.response.status;
	}

	beforeEach(() => {
		api = cookieJarApi();
		bodies = [];
		server.events.on('request:start', async ({ request }) => {
			if (request.method === 'POST' && new URL(request.url).pathname.startsWith('/api/v1/matches/'))
				bodies.push((await request.clone().json()) as Record<string, unknown>);
		});
	});
	afterEach(() => server.events.removeAllListeners());

	const capped: MatchInput = {
		format: 'singles',
		playedOn: '2026-11-12',
		teamA: [tamsin],
		teamB: [codeOf('rosa')],
		games: [{ teamA: 15, teamB: 14 }],
		gameTarget: 11,
		winBy: 2,
		scoreCap: 15
	};

	it('records a 15-14 game to 11 with a cap of 15', async () => {
		expect(await signIn(VERIFIED_EMAIL)).toBe(200);
		// A day with no earlier report of these two.
		const answer = await submitMatch({ ...capped, playedOn: '2026-11-16' }, tamsin, { api });
		if (!('match' in answer)) throw new Error('expected the match to be recorded');
		const { match } = answer;
		expect(match).toMatchObject({ winBy: 2, scoreCap: 15 });
		await vi.waitFor(() => expect(bodies).toHaveLength(1));
		expect(bodies[0]).toMatchObject({ win_by: 2, score_cap: 15 });
	});

	it('sends 2 and null for an ordinary match', async () => {
		expect(await signIn(VERIFIED_EMAIL)).toBe(200);
		const ordinary: MatchInput = {
			format: 'singles',
			playedOn: '2026-11-16',
			teamA: [tamsin],
			teamB: [codeOf('kit')],
			games: [{ teamA: 11, teamB: 6 }]
		};
		await submitMatch(ordinary, tamsin, { api });
		await vi.waitFor(() => expect(bodies).toHaveLength(1));
		expect(bodies[0]).toMatchObject({ win_by: 2, score_cap: null });
	});

	it('keeps both in a queued match', async () => {
		const add = vi.fn().mockResolvedValue(undefined);
		await queueMatch({ ...capped, winBy: 1 }, tamsin, olderDraft, [], { add });
		expect(add.mock.calls[0][0].body).toMatchObject({ win_by: 1, score_cap: 15 });
	});

	it('removes the cap with null in a correction', async () => {
		expect(await signIn(VERIFIED_EMAIL)).toBe(200);
		// Tamsin against Rosa, pending.
		const pending = buildCode('match', '3FTB8ZRMK6P') as MatchCode;
		const first = await correctMatch(pending, capped, tamsin, { api });
		expect(first.match.scoreCap).toBe(15);
		const second = await correctMatch(
			first.match.code,
			{ ...capped, games: [{ teamA: 11, teamB: 4 }], scoreCap: null },
			tamsin,
			{ api }
		);
		expect(second.match.scoreCap).toBeNull();
		await vi.waitFor(() => expect(bodies).toHaveLength(2));
		expect(bodies[0]).toMatchObject({ win_by: 2, score_cap: 15 });
		expect(bodies[1]).toMatchObject({ win_by: 2, score_cap: null });
	});

	it('sends both when an organizer settles a dispute', async () => {
		await signIn(MANAGER_EMAIL);
		await api.allauth.POST('/_allauth/{client}/v1/auth/2fa/authenticate', {
			params: allauthParams,
			body: { code: MOCK_TOTP_CODE }
		});
		// Tamsin and Rosa against Oren and Nell, at an Event, disputed.
		const { match } = await correctDisputedMatch(
			buildCode('match', EVENT_MATCH) as MatchCode,
			{
				format: 'doubles',
				playedOn: '2026-11-04',
				teamA: [tamsin, codeOf('rosa')],
				teamB: [codeOf('oren'), codeOf('nell')],
				games: [{ teamA: 13, teamB: 12 }],
				gameTarget: 11,
				winBy: 1,
				scoreCap: 15
			},
			'The score sheet says 13 to 12.',
			{ api }
		);
		expect(match).toMatchObject({ winBy: 1, scoreCap: 15 });
		await vi.waitFor(() => expect(bodies).toHaveLength(1));
		expect(bodies[0]).toMatchObject({ win_by: 1, score_cap: 15 });
	});
});
