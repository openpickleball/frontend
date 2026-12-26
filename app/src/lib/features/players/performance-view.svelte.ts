import { api as appApi, unwrap, type ApiOption } from '#lib/api/index.js';
import type { MatchFormat } from '#lib/domain/index.js';
import { OwnFormatView } from './own-format-view.svelte.js';
import { nullOn404 } from './services.js';
import type { Performance } from './types.js';

/**
 * Your matches of the last year in `format` against what the ratings predicted, from `GET
 * players/{code}/stats/performance` (`get_player_performance`). `code` is the signed-in player's
 * own: the backend answers 404 for any other. `null` on a 404, which a backend from before the
 * operation sends too. Everything is as sent. Throws an `AppError` for anything else. Not in
 * `services.ts`, which is part of what Home downloads first.
 */
export async function fetchMyPerformance(
	code: string,
	format: MatchFormat,
	{ api = appApi }: ApiOption = {}
): Promise<Performance | null> {
	return nullOn404(async () => {
		const dto = await unwrap(
			api.open.GET('/api/v1/players/{code}/stats/performance', {
				params: { path: { code }, query: { format } }
			})
		);
		return {
			format: dto.format,
			matches: dto.matches.map((match) => ({
				code: match.code,
				playedOn: match.played_on,
				expectedShare: match.expected_share,
				actualShare: match.actual_share,
				difference: match.difference
			})),
			matchesCompared: dto.matches_compared,
			matchesLeftOut: dto.matches_left_out,
			minimum: dto.minimum,
			needed: dto.needed,
			averageDifference: dto.average_difference,
			demonstration: dto.demonstration
		};
	});
}

/** Your results against the ratings in the picked format, for your own Insights page (frontend#798). */
export class PerformanceView extends OwnFormatView<Performance> {
	constructor(
		fetch: (code: string, format: MatchFormat) => Promise<Performance | null> = fetchMyPerformance
	) {
		super(fetch);
	}
}
