import { api as appApi, isAppError, unwrap, type ApiOption } from '#lib/api/index.js';
import type { PlayerRowRating } from '#lib/features/players/index.js';

/** The formats with a chance: the two the format picker has. */
export type ChanceFormat = 'singles' | 'doubles';

/** Who plays, by OPEN code. Your own code is on `team`. */
export type ChanceQuestion = {
	format: ChanceFormat;
	team: readonly string[];
	opponents: readonly string[];
};

/** One player in an answer. The API sends no names. */
export type ChancePlayer = {
	code: string;
	side: 'team' | 'opponents';
	/** The rating the estimate used, as sent. Null when the player has none in the format. */
	rating: PlayerRowRating | null;
};

/** The estimate for one match, as the backend sent it. Nothing is worked out. */
export type MatchChance = {
	format: ChanceFormat;
	gameTarget: number;
	winBy: number;
	bestOf: number;
	/** Your team's chance, 1 to 99. Null when a player has no rating in the format. */
	winPercent: number | null;
	/** Your team, then the opponents. */
	players: ChancePlayer[];
	/** The codes of the players with no rating in the format. */
	unrated: string[];
	demonstration: boolean;
};

/**
 * Your team's chance to win a match, from `GET me/match-prediction` (`get_match_prediction`,
 * backend ADR 0146), for the API's default game format. Rejects with an `AppError`: a 404 for a
 * player nobody can be asked about, and for every question while the backend has it turned off.
 */
export async function fetchMatchChance(
	{ format, team, opponents }: ChanceQuestion,
	{ api = appApi }: ApiOption = {}
): Promise<MatchChance> {
	const dto = await unwrap(
		api.open.GET('/api/v1/me/match-prediction', {
			params: { query: { format, team: [...team], opponents: [...opponents] } }
		})
	);
	return {
		format: dto.format,
		gameTarget: dto.game_target,
		winBy: dto.win_by,
		bestOf: dto.best_of,
		winPercent: dto.win_percent,
		players: dto.players.map(({ code, side, rating }) => ({
			code,
			side,
			rating: rating && { value: rating.rating, reliabilityLevel: rating.reliability_level }
		})),
		unrated: dto.unrated,
		demonstration: dto.demonstration
	};
}

/** Whether the backend answers these questions at all. `unknown` when it could not say. */
export type ChanceAnswerable = 'on' | 'off' | 'unknown';

/** Asks whether estimates are on, for the player's own code. Never rejects. */
export type ChanceAvailable = (
	own: string,
	options?: { fresh?: boolean }
) => Promise<ChanceAnswerable>;

/**
 * Finds out whether the backend has match predictions turned on, which no endpoint says. It asks
 * one question that is wrong on purpose (`wrong`), with the player on both sides. Trying a score
 * asks its own (`createScoreAvailability`). Backend ADR 0146 fixes the order of the checks, and ADR
 * 0160 keeps it: turned on, that is a 422 before any other player or rating is read, and
 * turned off, everything is a 404. So the 422 in the browser's network log is expected. A known
 * answer is kept, and calls that overlap share the question that is out. `fresh` asks anew, past
 * both, and an older question's late answer never replaces a newer one.
 */
export function createChanceAvailability(
	options: ApiOption = {},
	wrong: (own: string, options: ApiOption) => Promise<unknown> = (own, option) =>
		fetchMatchChance({ format: 'singles', team: [own], opponents: [own] }, option)
): ChanceAvailable {
	/** The newest known answer, by the order the questions were sent in. */
	let known: { answer: 'on' | 'off'; order: number } | null = null;
	/** The newest question still out. */
	let out: { own: string; answer: Promise<ChanceAnswerable> } | null = null;
	let sent = 0;

	async function ask(own: string, order: number): Promise<ChanceAnswerable> {
		try {
			await wrong(own, options);
		} catch (cause) {
			const status = isAppError(cause) ? cause.status : null;
			if (status === 422 || status === 404) {
				const answer = status === 422 ? 'on' : 'off';
				if (!known || known.order < order) known = { answer, order };
				return answer;
			}
		}
		return 'unknown';
	}

	return async (own, { fresh = false } = {}) => {
		if (!fresh && known) return known.answer;
		if (!fresh && out?.own === own) return out.answer;
		const question = { own, answer: ask(own, ++sent) };
		out = question;
		const answer = await question.answer;
		if (out === question) out = null;
		return answer;
	};
}

/** The app's own, whose answer is kept until the page is loaded again. */
export const chanceAvailable = createChanceAvailability();
