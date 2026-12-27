import type { components } from '../../api/generated/open';
import { openHttp as http } from '../http';
import { unauthorized, validationError } from '../responses';
import type { MockStore } from '../store';
import { ratedMatch } from './highlights';
import { countedMatches, formatParam, shown } from './insights-summary';

type Schemas = components['schemas'];

/** The constants of `apps/insights/match_map.py` in the backend. */
const MATCH_MAP_MINIMUM = 5;
const MATCH_MAP_LIMIT = 200;

/** `match_map`: the player's own counted matches in one format, by the other team's rating. */
function matchMap(
	store: MockStore,
	code: string | undefined,
	format: Schemas['MatchFormat']
): Schemas['MatchMapOut'] {
	const counted = countedMatches(store, code).filter(({ match }) => match.format === format);
	const rated = counted.map((side) => ratedMatch(store, side)).filter((one) => one !== null);
	const part = shown(rated.length, MATCH_MAP_MINIMUM);
	const listed = part.state === 'ready' ? rated.slice(-MATCH_MAP_LIMIT) : [];
	return {
		format,
		...part,
		matches_compared: rated.length,
		matches_left_out: counted.length - rated.length,
		older_matches_count: part.state === 'ready' ? rated.length - listed.length : 0,
		matches: listed.map(({ out }) => ({
			code: out.code,
			played_on: out.played_on,
			result: out.result,
			opponent_rating: out.opponent_rating,
			opponent_reliability: out.opponent_reliability,
			provisional: out.provisional
		})),
		demonstration: true
	};
}

/**
 * `GET me/insights/match-map`, after `get_my_match_map` in the backend (backend#851): the
 * signed-in account's newest matches in one format, each with the other team's rating before it. A
 * match with no `prediction`, or with an inactive player, is only counted. An account with no
 * player gets an empty map. Placed after the OPEN handlers, so their gates run first.
 */
export function createMatchMapHandlers(store: MockStore) {
	return [
		http.get('/api/v1/me/insights/match-map', ({ request, response }) => {
			const account = store.currentAccount();
			if (!account) return response.untyped(unauthorized());
			const format = formatParam(new URL(request.url).searchParams);
			if (typeof format === 'object') return response.untyped(validationError([format]));
			return response(200).json(
				matchMap(store, store.playerOfAccount(account.email)?.code, format),
				{ headers: { 'Cache-Control': 'no-store' } }
			);
		})
	];
}
