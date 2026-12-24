import { api as appApi, unwrap } from '#lib/api/index.js';
import type { ApiOption } from '#lib/api/index.js';
import { OwnInsightView } from './own-insight-view.svelte.js';
import { toHeadToHead } from './partner-stats.js';
import { nullOn404 } from './services.js';
import type { FrequentOpponents } from './types.js';

/**
 * The opponents you met most, from `GET me/insights/opponents` (`get_my_frequent_opponents`). It
 * always answers for the signed-in player, whichever page asks, so only your own page may ask.
 * `null` on a 404: the operation never sends one, so the backend doesn't have it yet. Throws an
 * `AppError` for anything else. Not in `services.ts`, which is part of what Home downloads first.
 */
export async function fetchMyOpponents({
	api = appApi
}: ApiOption = {}): Promise<FrequentOpponents | null> {
	return nullOn404(async () => {
		const dto = await unwrap(api.open.GET('/api/v1/me/insights/opponents'));
		return {
			state: dto.state,
			minimum: dto.minimum,
			needed: dto.needed,
			opponents: dto.opponents.map((item) => ({
				...toHeadToHead(item),
				lastMetOn: item.last_met_on
			}))
		};
	});
}

/** The opponents you met most, for your own Insights page (frontend#917). */
export class FrequentOpponentsView extends OwnInsightView<FrequentOpponents> {
	constructor(fetch: () => Promise<FrequentOpponents | null> = fetchMyOpponents) {
		super(fetch);
	}
}
