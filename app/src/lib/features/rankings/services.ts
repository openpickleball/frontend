import { api as appApi, unwrap, type ApiOption } from '#lib/api/index.js';
import {
	rankingQuery,
	toRankingPage,
	type RankingArea,
	type RankingFormat,
	type RankingPage
} from './rankings.js';

/**
 * One page of a ranking from `GET rankings` (`list_rankings`), everywhere or in an area, best
 * first, `offset` entries in.
 * The backend decides who appears, in what order and with which rank. Throws an `AppError` on
 * any failure.
 */
export async function listRankings(
	format: RankingFormat,
	area: RankingArea,
	offset: number,
	{ api = appApi }: ApiOption = {}
): Promise<RankingPage> {
	const dto = await unwrap(
		api.open.GET('/api/v1/rankings', { params: { query: rankingQuery(format, area, offset) } })
	);
	return toRankingPage(dto);
}
