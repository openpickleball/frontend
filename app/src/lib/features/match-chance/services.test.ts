import { describe, expect, it } from 'vitest';
import { createApi, isAppError, type Api } from '#lib/api/index.js';
import { createChanceAvailability, fetchMatchChance } from './services.js';

// A client that gives each request the next answer, and keeps the queries it was sent. Made-up
// codes and numbers.

type Answer = { status: number; body?: unknown } | 'offline';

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

const rating = (value: number, level: string) => ({
	rating: value,
	reliability: 41,
	reliability_level: level,
	official: true,
	provisional: false,
	established: true,
	spec_version: '1.0.0rc1',
	demonstration: true,
	updated_at: '2026-12-02T09:00:00Z',
	matches_played: 12,
	last_played: '2026-11-28'
});

const PATH = '/api/v1/me/match-prediction';

describe('fetchMatchChance', () => {
	it('sends the two teams and keeps the answer as sent', async () => {
		const { api, asked } = answering({
			status: 200,
			body: {
				format: 'doubles',
				scoring_type: 'side_out',
				game_target: 11,
				win_by: 2,
				best_of: 1,
				win_percent: 57,
				players: [
					{ code: 'P-AAAA-AAA1', side: 'team', rating: rating(3.417, 'reliable') },
					{ code: 'P-AAAA-AAA2', side: 'team', rating: rating(3.1, 'building') },
					{ code: 'P-AAAA-AAA3', side: 'opponents', rating: rating(3.3, 'new') },
					{ code: 'P-AAAA-AAA4', side: 'opponents', rating: null }
				],
				unrated: ['P-AAAA-AAA4'],
				provisional: false,
				demonstration: true,
				note: 'Made-up note.'
			}
		});
		const chance = await fetchMatchChance(
			{
				format: 'doubles',
				team: ['P-AAAA-AAA1', 'P-AAAA-AAA2'],
				opponents: ['P-AAAA-AAA3', 'P-AAAA-AAA4']
			},
			{ api }
		);
		expect(asked).toEqual([
			`${PATH}?format=doubles&team=P-AAAA-AAA1&team=P-AAAA-AAA2&opponents=P-AAAA-AAA3&opponents=P-AAAA-AAA4`
		]);
		expect(chance).toEqual({
			format: 'doubles',
			gameTarget: 11,
			winBy: 2,
			bestOf: 1,
			winPercent: 57,
			players: [
				{
					code: 'P-AAAA-AAA1',
					side: 'team',
					rating: { value: 3.417, reliabilityLevel: 'reliable' }
				},
				{ code: 'P-AAAA-AAA2', side: 'team', rating: { value: 3.1, reliabilityLevel: 'building' } },
				{ code: 'P-AAAA-AAA3', side: 'opponents', rating: { value: 3.3, reliabilityLevel: 'new' } },
				{ code: 'P-AAAA-AAA4', side: 'opponents', rating: null }
			],
			unrated: ['P-AAAA-AAA4'],
			demonstration: true
		});
	});

	it('rejects with the AppError of a refusal', async () => {
		const { api } = answering({ status: 503 });
		const failed = await fetchMatchChance(
			{ format: 'singles', team: ['P-AAAA-AAA1'], opponents: ['P-AAAA-AAA2'] },
			{ api }
		).catch((error: unknown) => error);
		expect(isAppError(failed) && failed.status).toBe(503);
	});
});

describe('createChanceAvailability', () => {
	const ME = 'P-AAAA-AAA1';

	it('asks a question that is wrong on purpose: you on both sides', async () => {
		const { api, asked } = answering({ status: 422 });
		await createChanceAvailability({ api })(ME);
		expect(asked).toEqual([`${PATH}?format=singles&team=${ME}&opponents=${ME}`]);
	});

	it.each([
		[422, 'on'],
		[404, 'off']
	])('reads a %i as %s, and asks once', async (status, expected) => {
		const { api, asked } = answering({ status });
		const available = createChanceAvailability({ api });
		expect(await available(ME)).toBe(expected);
		expect(await available(ME)).toBe(expected);
		expect(asked).toHaveLength(1);
	});

	it.each([['offline'], [401], [403], [429], [500], [503]] as const)(
		'does not know after %s, and asks again next time',
		async (failure) => {
			const { api, asked } = answering(failure === 'offline' ? failure : { status: failure }, {
				status: 422
			});
			const available = createChanceAvailability({ api });
			expect(await available(ME)).toBe('unknown');
			expect(await available(ME)).toBe('on');
			expect(asked).toHaveLength(2);
		}
	);

	it('asks past the kept answer when told to, and keeps the new one', async () => {
		const { api, asked } = answering({ status: 422 }, { status: 404 });
		const available = createChanceAvailability({ api });
		expect(await available(ME)).toBe('on');
		expect(await available(ME, { fresh: true })).toBe('off');
		expect(await available(ME)).toBe('off');
		expect(asked).toHaveLength(2);
	});
});
