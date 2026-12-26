import { normalizeCode } from '../../domain/codes';
import type { components } from '../../api/generated/open';
import { openHttp as http } from '../http';
import { TAMSIN } from '../player-matches';
import { notFound, unauthorized, validationError } from '../responses';
import type { MockStore } from '../store';
import { countedMatches, formatParam, summaryMatch, type Side } from './insights-summary';
import { rangeParams } from './insights';

type Schemas = components['schemas'];

/** The minimum the backend sends: under it, no average. */
export const MINIMUM = 5;

/** One match as sent, or null when it can't be compared. */
export function performanceOf(store: MockStore, side: Side): Schemas['MatchPerformanceOut'] | null {
	const { match, own } = side;
	const listed = [...match.teamA, ...match.teamB].every((code) => {
		const player = store.playerByCode(code);
		return player !== undefined && store.isListed(player);
	});
	if (match.expectedShare === undefined || !listed) return null;
	const { points_won, points_lost } = summaryMatch(side);
	// The fixtures hold the share of Tamsin's team, so the other team gets the rest.
	const expected = own.includes(TAMSIN) ? match.expectedShare : 1 - match.expectedShare;
	const actual = points_won / (points_won + points_lost);
	return {
		code: match.code,
		played_on: match.playedOn,
		expected_share: expected,
		actual_share: actual,
		difference: actual - expected,
		provisional: false
	};
}

/**
 * `GET players/{code}/stats/performance`, after `get_player_performance` in the backend
 * (backend#845, ADR 0162): each match that counts in one format, with the share of points the
 * ratings predicted for the player's team and the share it got. For the signed-in player's own
 * code only: any other gets a 404. A match with no `expectedShare`, or with an inactive player, is
 * only counted. Placed after the OPEN handlers, so their gates run first.
 */
export function createPerformanceHandlers(store: MockStore) {
	return [
		http.get('/api/v1/players/{code}/stats/performance', ({ request, params, response }) => {
			const account = store.currentAccount();
			if (!account) return response.untyped(unauthorized());
			const query = new URL(request.url).searchParams;
			const format = formatParam(query);
			const range = rangeParams(query);
			if (typeof format === 'object' || Array.isArray(range)) {
				return response.untyped(
					validationError([
						...(typeof format === 'object' ? [format] : []),
						...(Array.isArray(range) ? range : [])
					])
				);
			}
			const code = normalizeCode(params.code, 'player');
			const own = store.playerOfAccount(account.email)?.code;
			if (!code.ok || code.value !== own) return response.untyped(notFound());

			const counted = countedMatches(store, own).filter(
				({ match }) =>
					match.format === format && match.playedOn >= range.start && match.playedOn <= range.end
			);
			const matches = counted
				.map((side) => performanceOf(store, side))
				.filter((one) => one !== null);
			const total = matches.reduce((sum, one) => sum + one.difference, 0);
			return response(200).json(
				{
					code: own,
					format,
					start_date: range.start,
					end_date: range.end,
					matches,
					matches_compared: matches.length,
					matches_left_out: counted.length - matches.length,
					minimum: MINIMUM,
					needed: Math.max(MINIMUM - matches.length, 0),
					average_difference: matches.length < MINIMUM ? null : total / matches.length,
					demonstration: true
				},
				{ headers: { 'Cache-Control': 'no-store' } }
			);
		})
	];
}
