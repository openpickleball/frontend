import { api as appApi, unwrap, type ApiOption, type OpenComponents } from '#lib/api/index.js';
import type { MatchFormat } from '#lib/domain/index.js';
import type { Comebacks, InsightsSummary, WonAndLost } from './types.js';

/**
 * Your own matches in `format`, with your close games, comebacks, deciding games, points, streaks
 * and variety of play, from `GET me/insights/summary` (`get_my_insights`). It always answers for the
 * signed-in player, whichever page asks, so only your own page may ask. Everything is as sent.
 * Throws an `AppError` on a failure. Not in `services.ts`, which is part of what Home downloads
 * first.
 */
export async function fetchMyInsights(
	format: MatchFormat,
	{ api = appApi }: ApiOption = {}
): Promise<InsightsSummary> {
	const dto = await unwrap(
		api.open.GET('/api/v1/me/insights/summary', { params: { query: { format } } })
	);
	return {
		format: dto.format,
		matches: dto.matches.map((match) => ({
			code: match.code,
			playedOn: match.played_on,
			result: match.result,
			pointsWon: match.points_won,
			pointsLost: match.points_lost
		})),
		closeGames: toWonAndLost(dto.close_games),
		// The API's type says that both are always there, but a backend from before they were added
		// (backend#797) sends neither. The app can meet one, so keep these checks.
		comebacks: dto.comebacks ? toComebacks(dto.comebacks) : undefined,
		decidingGames: dto.deciding_games ? toWonAndLost(dto.deciding_games) : undefined,
		points: toWonAndLost(dto.points),
		streaks: {
			state: dto.streaks.state,
			minimum: dto.streaks.minimum,
			needed: dto.streaks.needed,
			currentResult: dto.streaks.current_result,
			currentLength: dto.streaks.current_length,
			bestWin: dto.streaks.best_win
		},
		variety: {
			state: dto.variety.state,
			minimum: dto.variety.minimum,
			needed: dto.variety.needed,
			partners: dto.variety.partners,
			opponents: dto.variety.opponents
		}
	};
}

function toWonAndLost({ state, minimum, needed, won, lost, share }: WonAndLost): WonAndLost {
	return { state, minimum, needed, won, lost, share };
}

function toComebacks(dto: OpenComponents['schemas']['ComebacksOut']): Comebacks {
	const { state, minimum, needed, won, matches_count: matchesCount, share } = dto;
	return { state, minimum, needed, won, matchesCount, share };
}
