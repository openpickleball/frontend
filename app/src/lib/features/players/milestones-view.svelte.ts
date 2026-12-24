import { api as appApi, unwrap } from '#lib/api/index.js';
import type { ApiOption } from '#lib/api/index.js';
import { isKnownKind } from './milestones.js';
import { OwnInsightView } from './own-insight-view.svelte.js';
import { nullOn404 } from './services.js';
import type { Milestones } from './types.js';

/**
 * Your milestones, from `GET me/insights/milestones` (`get_my_milestones`). It always answers for
 * the signed-in player, whichever page asks, so only your own page may ask. A kind the app has no
 * words for is dropped. `null` on a 404: the operation never sends one, so the backend doesn't have
 * it yet. Throws an `AppError` for anything else. Not in `services.ts`, which is part of what Home
 * downloads first.
 */
export async function fetchMyMilestones({
	api = appApi
}: ApiOption = {}): Promise<Milestones | null> {
	return nullOn404(async () => {
		const dto = await unwrap(api.open.GET('/api/v1/me/insights/milestones'));
		return {
			state: dto.state,
			minimum: dto.minimum,
			needed: dto.needed,
			reached: dto.reached
				.filter(({ kind }) => isKnownKind(kind))
				.map(({ kind, target, reached_on }) => ({ kind, target, reachedOn: reached_on })),
			upcoming: dto.upcoming
				.filter(({ kind }) => isKnownKind(kind))
				.map(({ kind, target, count, needed }) => ({ kind, target, count, needed }))
		};
	});
}

/** Your milestones, for your own Insights page (frontend#919). */
export class MilestonesView extends OwnInsightView<Milestones> {
	constructor(fetch: () => Promise<Milestones | null> = fetchMyMilestones) {
		super(fetch);
	}
}
