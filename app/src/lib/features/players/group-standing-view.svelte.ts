import { api as appApi, unwrap, type ApiOption, type OpenComponents } from '#lib/api/index.js';
import type { MatchFormat } from '#lib/domain/index.js';
import { OwnFormatView } from './own-format-view.svelte.js';
import { nullOn404 } from './services.js';
import type { GroupStanding, GroupStandings } from './types.js';

const toStanding = (dto: OpenComponents['schemas']['GroupStandingOut']): GroupStanding => ({
	standing: dto.standing,
	group: dto.group,
	releasedOn: dto.released_on,
	reason: dto.reason
});

/**
 * Where your rating in `format` is in your age group and in your division, from `GET
 * me/insights/group-standing` (`get_my_group_standing`, backend ADR 0168). It always answers for
 * the signed-in player, whichever page asks, so only your own page may ask. `null` on a 404: the
 * operation never sends one, so the backend doesn't have it yet. Everything is as sent. Throws an
 * `AppError` for anything else. Not in `services.ts`, which is part of what Home downloads first.
 */
export async function fetchMyGroupStanding(
	format: MatchFormat,
	{ api = appApi }: ApiOption = {}
): Promise<GroupStandings | null> {
	return nullOn404(async () => {
		const dto = await unwrap(
			api.open.GET('/api/v1/me/insights/group-standing', {
				params: { query: { rating_format: format } }
			})
		);
		return {
			format: dto.rating_format,
			age: toStanding(dto.age),
			division: toStanding(dto.division),
			demonstration: dto.demonstration
		};
	});
}

/** Your age group and division in the picked format, for your own Insights page (frontend#1001). */
export class GroupStandingView extends OwnFormatView<GroupStandings> {
	constructor(
		fetch: (format: MatchFormat) => Promise<GroupStandings | null> = fetchMyGroupStanding
	) {
		super((_player, format) => fetch(format));
	}
}
