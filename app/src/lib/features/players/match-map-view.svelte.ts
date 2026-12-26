import { api as appApi, unwrap, type ApiOption } from '#lib/api/index.js';
import type { MatchFormat } from '#lib/domain/index.js';
import { OwnFormatView } from './own-format-view.svelte.js';
import { nullOn404 } from './services.js';
import type { MatchMap } from './types.js';

/**
 * Your matches in `format` by the other team's rating at the time, from `GET me/insights/match-map`
 * (`get_my_match_map`). It always answers for the signed-in player, whichever page asks, so only
 * your own page may ask. `null` on a 404: the operation never sends one, so the backend doesn't
 * have it yet. Everything is as sent. The reliability is left out: it comes as a number, with no
 * level to show. Throws an `AppError` for anything else. Not in `services.ts`, which is part of
 * what Home downloads first.
 */
export async function fetchMyMatchMap(
	format: MatchFormat,
	{ api = appApi }: ApiOption = {}
): Promise<MatchMap | null> {
	return nullOn404(async () => {
		const dto = await unwrap(
			api.open.GET('/api/v1/me/insights/match-map', { params: { query: { format } } })
		);
		return {
			format: dto.format,
			state: dto.state,
			minimum: dto.minimum,
			needed: dto.needed,
			matchesCompared: dto.matches_compared,
			matchesLeftOut: dto.matches_left_out,
			olderMatchesCount: dto.older_matches_count,
			matches: dto.matches.map((match) => ({
				code: match.code,
				playedOn: match.played_on,
				result: match.result,
				opponentRating: match.opponent_rating
			})),
			demonstration: dto.demonstration
		};
	});
}

/** Your match map in the picked format, for your own Insights page (frontend#920). */
export class MatchMapView extends OwnFormatView<MatchMap> {
	constructor(fetch: (format: MatchFormat) => Promise<MatchMap | null> = fetchMyMatchMap) {
		super((_player, format) => fetch(format));
	}
}
