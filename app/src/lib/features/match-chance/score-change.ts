import { api as appApi, unwrap, type ApiOption, type AppError } from '#lib/api/index.js';
import type {
	BestOf,
	EventKind,
	FieldErrors,
	GameScore,
	GameTarget,
	WinBy
} from '#lib/domain/index.js';
import {
	createChanceAvailability,
	type ChanceAvailable,
	type ChanceFormat,
	type ChanceQuestion
} from './services.js';

/** The kind of match a score is tried for, as the API names it (`MatchType`). */
export type ScoreKind = EventKind | 'self_reported';

/** A finished match to try: who plays, what kind it is, and each game, your team first. */
export type ScoreQuestion = ChanceQuestion & {
	kind: ScoreKind;
	gameTarget: GameTarget;
	winBy: WinBy;
	bestOf: BestOf;
	games: readonly GameScore[];
};

/** What the score would do to your own rating, as the backend sent it. Nothing is worked out. */
export type ScoreChange = {
	format: ChanceFormat;
	kind: ScoreKind;
	gameTarget: number;
	winBy: number;
	bestOf: number;
	games: readonly GameScore[];
	/**
	 * `estimated` comes with a change. `unrated`: a player has no rating in the format. The other
	 * two: the match would not count, and `explanation` says why.
	 */
	outcome: 'estimated' | 'unrated' | 'repeat_limit' | 'not_counted';
	/** Up or down, not rounded. Null unless `estimated`. */
	change: number | null;
	/** The backend's own words, to show as they are. */
	explanation: string | null;
	/** The codes of the players with no rating in the format. */
	unrated: string[];
	demonstration: boolean;
};

/**
 * What a finished score would do to your own rating, from `GET me/rating-simulation`
 * (`get_rating_simulation`, backend ADR 0160). Rejects with an `AppError`: a 404 for a player nobody
 * can be asked about, and for every question while the backend has it turned off. A 503 is ordinary,
 * because OPEN tries one score at a time.
 */
export async function fetchScoreChange(
	{ format, team, opponents, kind, gameTarget, winBy, bestOf, games }: ScoreQuestion,
	{ api = appApi }: ApiOption = {}
): Promise<ScoreChange> {
	const dto = await unwrap(
		api.open.GET('/api/v1/me/rating-simulation', {
			params: {
				query: {
					format,
					team: [...team],
					opponents: [...opponents],
					match_type: kind,
					game_target: gameTarget,
					win_by: winBy,
					best_of: bestOf,
					games: games.map(({ teamA, teamB }) => `${teamA}-${teamB}`)
				}
			}
		})
	);
	return {
		format: dto.format,
		kind: dto.match_type,
		gameTarget: dto.game_target,
		winBy: dto.win_by,
		bestOf: dto.best_of,
		games: dto.games.map((game) => ({ teamA: game.team, teamB: game.opponents })),
		outcome: dto.outcome,
		change: dto.change,
		explanation: dto.explanation,
		unrated: dto.unrated,
		demonstration: dto.demonstration
	};
}

/**
 * Finds out whether the backend has score simulations turned on, with a question that is right but
 * for its teams, so nothing else refuses it first. The question uses one of the player's 100 a day,
 * so its answer is kept also when it is `unknown`: a press then tells. `fresh` asks anew.
 */
export function createScoreAvailability(options: ApiOption = {}): ChanceAvailable {
	const ask = createChanceAvailability(options, (own, option) =>
		fetchScoreChange(
			{
				format: 'singles',
				team: [own],
				opponents: [own],
				kind: 'self_reported',
				gameTarget: 11,
				winBy: 2,
				bestOf: 1,
				games: [{ teamA: 11, teamB: 0 }]
			},
			option
		)
	);
	let kept: ReturnType<ChanceAvailable> | null = null;
	return (own, { fresh = false } = {}) => {
		if (fresh || !kept) kept = ask(own, { fresh });
		return kept;
	};
}

/** The app's own, whose answer is kept until the page is loaded again. */
export const scoreAvailable = createScoreAvailability();

/**
 * The backend's refusal of a score, by the game's row in the form, or null when it refused something
 * else, a game the form doesn't have included. Games that don't finish the match are the last row's
 * error. `rows` is how many there are.
 */
export function gameErrors(error: AppError, rows: number): FieldErrors | null {
	if (error.kind !== 'validation') return null;
	const errors: FieldErrors = {};
	for (const [field, messages] of Object.entries(error.fields)) {
		const row = /^query\.games\.(\d+)$/.exec(field)?.[1];
		if (row !== undefined) {
			if (Number(row) < rows) errors[`games.${Number(row)}`] = messages;
		} else if (field === 'query.games' || field === 'query.best_of') {
			errors[`games.${rows - 1}`] ??= messages;
		}
	}
	return Object.keys(errors).length > 0 ? errors : null;
}
