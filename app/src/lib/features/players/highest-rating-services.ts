import { api as appApi, unwrap } from '#lib/api/index.js';
import { toPeakRatings } from './highest-rating.js';
import { nullOn404, type ReadOptions } from './services.js';
import type { PeakRatings } from './types.js';

/**
 * A player's highest ratings, from `GET players/{code}/peak-ratings` (`get_player_peak_ratings`,
 * backend ADR 0079). `null` on a 404: an unknown code, an inactive account, or a backend that
 * doesn't have it yet. Throws an `AppError` for anything else. Not in `services.ts`, which is part
 * of what Home downloads first.
 */
export async function fetchPeakRatings(
	code: string,
	{ api = appApi, viewAs }: ReadOptions = {}
): Promise<PeakRatings | null> {
	return nullOn404(async () =>
		toPeakRatings(
			await unwrap(
				api.open.GET('/api/v1/players/{code}/peak-ratings', {
					params: { path: { code }, query: { view_as: viewAs } }
				})
			)
		)
	);
}
