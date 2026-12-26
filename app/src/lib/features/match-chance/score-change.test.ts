import { describe, expect, it } from 'vitest';
import { AppError, createApi, isAppError, type Api } from '#lib/api/index.js';
import { ScoreCheck } from './score-change.svelte.js';
import {
	createScoreAvailability,
	fetchScoreChange,
	gameErrors,
	type ScoreChange,
	type ScoreQuestion
} from './score-change.js';

// What the app asks about a score, and what it keeps of the answer. Made-up codes and numbers.

const ME = 'P-AAAA-AAA1';
const PATH = '/api/v1/me/rating-simulation';
const QUESTION: ScoreQuestion = {
	format: 'doubles',
	team: [ME, 'P-AAAA-AAA2'],
	opponents: ['P-AAAA-AAA3', 'P-AAAA-AAA4'],
	kind: 'league',
	gameTarget: 15,
	winBy: 1,
	bestOf: 3,
	games: [
		{ teamA: 15, teamB: 7 },
		{ teamA: 9, teamB: 15 },
		{ teamA: 15, teamB: 14 }
	]
};

type Answer = { status: number; body?: unknown } | 'offline';

/** A client that gives each request the next answer, and keeps what it was asked. */
function answering(...answers: Answer[]): { api: Api; asked: string[] } {
	const asked: string[] = [];
	const api = createApi({
		baseUrl: 'http://localhost',
		fetch: async (input) => {
			const url = new URL(input instanceof Request ? input.url : String(input));
			asked.push(`${url.pathname}${url.search}`);
			const answer = answers.shift() ?? 'offline';
			if (answer === 'offline') throw new TypeError('made-up lost connection');
			return new Response(JSON.stringify(answer.body ?? { code: 'x', message: 'x', errors: [] }), {
				status: answer.status,
				headers: { 'Content-Type': 'application/json' }
			});
		}
	});
	return { api, asked };
}

describe('fetchScoreChange', () => {
	it('sends the teams, the kind and each game, your team first, and keeps the answer as sent', async () => {
		const { api, asked } = answering({
			status: 200,
			body: {
				format: 'doubles',
				match_type: 'league',
				scoring_type: 'side_out',
				game_target: 15,
				win_by: 1,
				best_of: 3,
				games: [
					{ team: 15, opponents: 7 },
					{ team: 9, opponents: 15 },
					{ team: 15, opponents: 14 }
				],
				outcome: 'estimated',
				change: -0.01934,
				explanation: 'Made-up reason.',
				unrated: [],
				provisional: true,
				demonstration: true,
				note: 'Made-up note.'
			}
		});
		const change = await fetchScoreChange(QUESTION, { api });
		expect(asked).toEqual([
			`${PATH}?format=doubles&team=P-AAAA-AAA1&team=P-AAAA-AAA2&opponents=P-AAAA-AAA3&opponents=P-AAAA-AAA4&match_type=league&game_target=15&win_by=1&best_of=3&games=15-7&games=9-15&games=15-14`
		]);
		expect(change).toEqual({
			format: 'doubles',
			kind: 'league',
			gameTarget: 15,
			winBy: 1,
			bestOf: 3,
			games: [
				{ teamA: 15, teamB: 7 },
				{ teamA: 9, teamB: 15 },
				{ teamA: 15, teamB: 14 }
			],
			outcome: 'estimated',
			change: -0.01934,
			explanation: 'Made-up reason.',
			unrated: [],
			demonstration: true
		});
	});

	it('rejects with the AppError of a refusal', async () => {
		const { api } = answering({ status: 503 });
		const failed = await fetchScoreChange(QUESTION, { api }).catch((error: unknown) => error);
		expect(isAppError(failed) && failed.status).toBe(503);
	});
});

describe('createScoreAvailability', () => {
	it('asks a question that only its teams make wrong: you on both sides', async () => {
		const { api, asked } = answering({ status: 422 });
		expect(await createScoreAvailability({ api })(ME)).toBe('on');
		expect(asked).toEqual([
			`${PATH}?format=singles&team=${ME}&opponents=${ME}&match_type=self_reported&game_target=11&win_by=2&best_of=1&games=11-0`
		]);
	});

	it('is off after a 404, and asks once', async () => {
		const { api, asked } = answering({ status: 404 });
		const available = createScoreAvailability({ api });
		expect(await available(ME)).toBe('off');
		expect(await available(ME)).toBe('off');
		expect(asked).toHaveLength(1);
	});

	it.each([['offline'], [429], [503]] as const)(
		'asks once also when it can not tell, after %s',
		async (failure) => {
			const { api, asked } = answering(failure === 'offline' ? failure : { status: failure }, {
				status: 422
			});
			const available = createScoreAvailability({ api });
			expect(await available(ME)).toBe('unknown');
			expect(await available(ME)).toBe('unknown');
			expect(asked).toHaveLength(1);
		}
	);

	it('asks again when told to, and keeps the new answer', async () => {
		const { api, asked } = answering({ status: 422 }, { status: 404 });
		const available = createScoreAvailability({ api });
		expect(await available(ME)).toBe('on');
		expect(await available(ME, { fresh: true })).toBe('off');
		expect(await available(ME)).toBe('off');
		expect(asked).toHaveLength(2);
	});
});

describe('gameErrors', () => {
	const refusal = (fields: Record<string, string[]>) =>
		new AppError({
			kind: 'validation',
			status: 422,
			code: 'validation_error',
			message: 'x',
			fields
		});

	it('puts a refused game on its row', () => {
		expect(gameErrors(refusal({ 'query.games.1': ['Made up.'] }), 3)).toEqual({
			'games.1': ['Made up.']
		});
	});

	it('puts a match the games do not finish on the last row', () => {
		expect(gameErrors(refusal({ 'query.games': ['Made up.'] }), 3)).toEqual({
			'games.2': ['Made up.']
		});
		expect(gameErrors(refusal({ 'query.best_of': ['Made up.'] }), 1)).toEqual({
			'games.0': ['Made up.']
		});
	});

	it('leaves out a game that has no row', () => {
		expect(gameErrors(refusal({ 'query.games.7': ['Made up.'] }), 3)).toBeNull();
		expect(
			gameErrors(refusal({ 'query.games.3': ['Made up.'], 'query.games.2': ['Shown.'] }), 3)
		).toEqual({ 'games.2': ['Shown.'] });
	});

	it('is null for anything else', () => {
		expect(gameErrors(refusal({ 'query.team': ['Made up.'] }), 1)).toBeNull();
		expect(gameErrors(refusal({}), 1)).toBeNull();
		const failed = new AppError({
			kind: 'server',
			status: 503,
			code: 'x',
			message: 'x',
			fields: { 'query.games.0': ['x'] }
		});
		expect(gameErrors(failed, 1)).toBeNull();
	});
});

describe('ScoreCheck', () => {
	const CHANGE: ScoreChange = {
		format: 'doubles',
		kind: 'league',
		gameTarget: 15,
		winBy: 1,
		bestOf: 3,
		games: QUESTION.games,
		outcome: 'estimated',
		change: 0.0213,
		explanation: null,
		unrated: [],
		demonstration: true
	};

	/** A check whose question the test answers. */
	function held() {
		const answers: ((change: ScoreChange) => void)[] = [];
		const check = new ScoreCheck(ME, {
			fetch: () => new Promise((resolve) => answers.push(resolve)),
			available: async () => 'on'
		});
		return { check, answers };
	}

	it.each<[string, ScoreQuestion | null]>([
		['another player', { ...QUESTION, opponents: ['P-AAAA-AAA3', 'P-AAAA-AAA5'] }],
		['the other format', { ...QUESTION, format: 'singles' }],
		['another kind', { ...QUESTION, kind: 'tournament' }],
		['another target', { ...QUESTION, gameTarget: 21 }],
		['another margin', { ...QUESTION, winBy: 2 }],
		['another score', { ...QUESTION, games: [{ teamA: 15, teamB: 7 }] }],
		['a score that is not finished', null]
	])('drops an answer, a late one too, for %s', async (_name, other) => {
		const { check, answers } = held();
		const first = check.ask(QUESTION);
		answers[0](CHANGE);
		expect(await first).toBe(true);
		check.follow({ ...QUESTION });
		expect(check.chance).toEqual(CHANGE);
		check.follow(other);
		expect(check.chance).toBeNull();

		const late = check.ask(QUESTION);
		check.follow(other);
		answers[1](CHANGE);
		expect(await late).toBe(false);
		expect(check.chance).toBeNull();
		expect(check.status).toBe('idle');
	});
});
