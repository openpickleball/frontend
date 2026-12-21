/**
 * The win-by margin and the score cap (frontend#571). Ported from backend
 * `apps/matches/tests/test_win_by_and_score_cap.py` at `v0.1.3`. Test names in the backend are in
 * the comments. Codes are made up.
 */
import { describe, expect, it } from 'vitest';
import type { components } from '../api/generated/open';
import { buildCode } from './codes';
import { toMatch } from './mappers';
import { SCORING_TYPES } from './models';
import { matchInputSchema, zodFieldErrors } from './schemas';
import { validateMatch, type Issue } from './scores';

const A1 = buildCode('player', 'AAAA111');
const B1 = buildCode('player', 'BBBB111');
// The backend freezes its clock at this moment.
const NOW = new Date('2026-06-15T12:00:00Z');

const games = (...scores: [number, number][]) => scores.map(([teamA, teamB]) => ({ teamA, teamB }));

const draft = (overrides: Record<string, unknown> = {}) => ({
	format: 'singles',
	teamA: [A1],
	teamB: [B1],
	games: games([11, 5]),
	playedOn: '2026-06-01',
	...overrides
});

const validate = (overrides: Record<string, unknown> = {}) => validateMatch(draft(overrides), NOW);

/** Each issue as `field:code`, in order, or null when the match is accepted. */
function codes(overrides: Record<string, unknown>): string[] | null {
	const result = validate(overrides);
	return result.ok ? null : result.error.map((issue) => `${issue.field}:${issue.code}`);
}

function onlyIssue(overrides: Record<string, unknown>): Issue {
	const result = validate(overrides);
	if (result.ok) throw new Error('expected the match to fail');
	expect(result.error).toHaveLength(1);
	return result.error[0];
}

describe('win by and score cap', () => {
	// test_the_defaults_are_win_by_2_and_no_cap
	it.each([{}, { winBy: null, scoreCap: null }])('defaults to 2 and none for %j', (given) => {
		expect(validate(given)).toMatchObject({ ok: true, value: { winBy: 2, scoreCap: null } });
	});

	// test_a_15_14_game_to_11_with_a_cap_of_15_is_accepted
	it('accepts 15-14 to 11 with a cap of 15', () => {
		expect(validate({ games: games([15, 14]), gameTarget: 11, scoreCap: 15 })).toMatchObject({
			ok: true,
			value: { games: games([15, 14]), scoreCap: 15, winBy: 2 }
		});
	});

	// CAP_TABLE: win by, score cap, score, code
	const CAP_TABLE: [number, number | null, [number, number], string | null][] = [
		[2, 15, [15, 14], null],
		[2, 15, [15, 13], null],
		[2, 15, [14, 12], null],
		[2, 15, [11, 9], null],
		[2, 15, [11, 10], 'not_won_by_two'],
		[2, 15, [16, 14], 'above_score_cap'],
		[2, 15, [15, 12], 'capped_score_unreachable'],
		[2, 15, [14, 13], 'played_past_target'],
		[2, 12, [12, 11], null],
		[2, 12, [12, 10], null],
		[2, null, [15, 14], 'played_past_target'],
		[1, null, [11, 10], null],
		[1, null, [11, 3], null],
		[1, null, [12, 11], null],
		[1, null, [13, 11], 'played_past_target'],
		[1, 15, [11, 10], null],
		[1, 15, [15, 14], null],
		[1, 15, [15, 13], 'capped_score_unreachable'],
		[1, 15, [16, 15], 'above_score_cap']
	];

	// test_games_against_the_win_by_and_cap
	describe.each(SCORING_TYPES)('%s', (scoringType) => {
		it.each(CAP_TABLE)('win by %j, cap %j, score %j -> %s', (winBy, scoreCap, score, code) => {
			const [high, low] = score;
			const expected = code === null ? null : [`games.0:${code}`];
			const given = { gameTarget: 11, winBy, scoreCap, scoringType };
			expect(codes({ ...given, games: games([high, low]) })).toEqual(expected);
			expect(codes({ ...given, games: games([low, high]) })).toEqual(expected);
		});
	});

	/**
	 * test_the_game_rules_match_the_engine. The backend compares itself with the engine's
	 * `GameFormat`. The last column is every game that engine (1.0.0) accepts up to 7 points past the
	 * target, as `winner:lowest-highest loser`.
	 */
	const ENGINE: [number, number, number | null, string][] = [
		[11, 1, null, '11:0-10 12:11-11 13:12-12 14:13-13 15:14-14 16:15-15 17:16-16 18:17-17'],
		[11, 1, 12, '11:0-10 12:11-11'],
		[11, 1, 13, '11:0-10 12:11-11 13:12-12'],
		[11, 1, 15, '11:0-10 12:11-11 13:12-12 14:13-13 15:14-14'],
		[11, 2, null, '11:0-9 12:10-10 13:11-11 14:12-12 15:13-13 16:14-14 17:15-15 18:16-16'],
		[11, 2, 12, '11:0-9 12:10-11'],
		[11, 2, 13, '11:0-9 12:10-10 13:11-12'],
		[11, 2, 15, '11:0-9 12:10-10 13:11-11 14:12-12 15:13-14'],
		[15, 1, null, '15:0-14 16:15-15 17:16-16 18:17-17 19:18-18 20:19-19 21:20-20 22:21-21'],
		[15, 1, 16, '15:0-14 16:15-15'],
		[15, 1, 17, '15:0-14 16:15-15 17:16-16'],
		[15, 1, 19, '15:0-14 16:15-15 17:16-16 18:17-17 19:18-18'],
		[15, 2, null, '15:0-13 16:14-14 17:15-15 18:16-16 19:17-17 20:18-18 21:19-19 22:20-20'],
		[15, 2, 16, '15:0-13 16:14-15'],
		[15, 2, 17, '15:0-13 16:14-14 17:15-16'],
		[15, 2, 19, '15:0-13 16:14-14 17:15-15 18:16-16 19:17-18'],
		[21, 1, null, '21:0-20 22:21-21 23:22-22 24:23-23 25:24-24 26:25-25 27:26-26 28:27-27'],
		[21, 1, 22, '21:0-20 22:21-21'],
		[21, 1, 23, '21:0-20 22:21-21 23:22-22'],
		[21, 1, 25, '21:0-20 22:21-21 23:22-22 24:23-23 25:24-24'],
		[21, 2, null, '21:0-19 22:20-20 23:21-21 24:22-22 25:23-23 26:24-24 27:25-25 28:26-26'],
		[21, 2, 22, '21:0-19 22:20-21'],
		[21, 2, 23, '21:0-19 22:20-20 23:21-22'],
		[21, 2, 25, '21:0-19 22:20-20 23:21-21 24:22-22 25:23-24']
	];

	it.each(ENGINE)(
		'accepts the same games as the engine: to %i, win by %i, cap %j',
		(gameTarget, winBy, scoreCap, accepted) => {
			const ours: string[] = [];
			for (let high = 0; high < gameTarget + 8; high++) {
				const lows: number[] = [];
				for (let low = 0; low < high; low++) {
					if (validate({ games: games([high, low]), gameTarget, winBy, scoreCap }).ok) {
						lows.push(low);
					}
				}
				// Every low in between is accepted too, or the count gives the gap away.
				if (lows.length === 0) continue;
				const [first, last] = [lows[0], lows[lows.length - 1]];
				expect(lows).toHaveLength(last - first + 1);
				ours.push(`${high}:${first}-${last}`);
			}
			expect(ours.join(' ')).toBe(accepted);
		}
	);

	it('words each refusal as the backend does', () => {
		const message = (overrides: Record<string, unknown>) => onlyIssue(overrides).message;
		expect(message({ games: games([17, 13]), scoreCap: 16 })).toBe(
			'Game 1: a game ends at the score cap.'
		);
		expect(message({ games: games([15, 12]), scoreCap: 15 })).toBe(
			'Game 1: a game that reaches the score cap ends there, with the loser within 2 points.'
		);
		expect(message({ games: games([13, 11]), winBy: 1 })).toBe(
			'Game 1: a game played past the target ends when one team leads by 1.'
		);
		expect(message({ winBy: 3 })).toBe('Choose a win-by of 1 or 2.');
		expect(message({ scoreCap: 11 })).toBe('Enter a score cap above the game target, or none.');
	});

	// test_a_win_by_other_than_1_or_2_is_refused (2.0 is the integer 2 in JavaScript)
	it.each([0, 3, true, '2', NaN, 1.5])('refuses a win-by of %j', (winBy) => {
		expect(codes({ winBy })).toEqual(['win_by:invalid_choice']);
	});

	// test_a_cap_not_above_the_target_is_refused (15.0 is the integer 15 in JavaScript)
	it.each([11, 10, 0, -1, true, '15', NaN, 15.5])('refuses a cap of %j to 11', (scoreCap) => {
		expect(codes({ scoreCap, gameTarget: 11 })).toEqual(['score_cap:invalid']);
	});

	// test_a_cap_is_compared_with_the_chosen_target
	it('compares the cap with the chosen target', () => {
		expect(codes({ scoreCap: 15, gameTarget: 15, games: games([15, 3]) })).toEqual([
			'score_cap:invalid'
		]);
		expect(codes({ scoreCap: 25, gameTarget: 21, games: games([25, 24]) })).toBeNull();
	});

	// test_a_bad_cap_is_reported_with_a_bad_target
	it('compares the cap with the lowest target when the target is not valid', () => {
		expect(codes({ scoreCap: -3, gameTarget: 12 })).toEqual([
			'game_target:invalid_choice',
			'score_cap:invalid'
		]);
		expect(codes({ scoreCap: 12, gameTarget: 12 })).toEqual(['game_target:invalid_choice']);
	});

	it('checks only the shape of the scores without a valid win-by, and works out no best of', () => {
		expect(codes({ winBy: 3, games: games([11, 10], [10, 11]) })).toEqual([
			'win_by:invalid_choice'
		]);
		expect(codes({ winBy: 3, games: games([9, 9]) })).toEqual([
			'win_by:invalid_choice',
			'games.0:tie'
		]);
	});

	it('checks the scores with no cap when the cap is not valid, and works out no best of', () => {
		expect(codes({ scoreCap: 5, games: games([11, 5], [5, 11]) })).toEqual(['score_cap:invalid']);
		expect(codes({ scoreCap: 5, games: games([15, 14]) })).toEqual([
			'score_cap:invalid',
			'games.0:played_past_target'
		]);
	});
});

describe('matchInputSchema with a win-by and a cap', () => {
	it('keeps both', () => {
		expect(
			matchInputSchema.parse(draft({ games: games([12, 11]), winBy: 1, scoreCap: 15 }))
		).toMatchObject({ winBy: 1, scoreCap: 15 });
	});

	it('keys their issues as win_by and score_cap', () => {
		const result = matchInputSchema.safeParse(draft({ winBy: 3, scoreCap: 11 }));
		expect(!result.success && Object.keys(zodFieldErrors(result.error))).toEqual([
			'win_by',
			'score_cap'
		]);
	});
});

describe('toMatch with a win-by and a cap', () => {
	const dto: components['schemas']['MatchOut'] = {
		code: buildCode('match', 'MAT11111111'),
		my_team: null,
		my_decision: 'none',
		another_match: false,
		confirmed_by_team: null,
		created_at: '2026-06-01T18:00:00Z',
		status: 'pending',
		format: 'singles',
		played_on: '2026-06-01',
		best_of: 1,
		scoring_type: 'side_out',
		game_target: 11,
		win_by: 2,
		score_cap: 15,
		team_a: [{ code: A1, display_name: 'Sam Example' }],
		team_b: [{ code: B1, display_name: 'Robin Example' }],
		games: [{ number: 1, team_a: 15, team_b: 14 }],
		event: null,
		club: null,
		sent_by_app: null,
		void_dispute: null,
		viewer_state: null,
		can_dispute: false,
		can_withdraw_dispute: false
	};

	it('carries both, and null for no cap', () => {
		expect(toMatch(dto)).toMatchObject({ winBy: 2, scoreCap: 15 });
		expect(toMatch({ ...dto, win_by: 1, score_cap: null })).toMatchObject({
			winBy: 1,
			scoreCap: null
		});
	});
});
