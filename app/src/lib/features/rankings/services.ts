import { api as appApi, unwrap, type ApiOption } from '#lib/api/index.js';
import {
	EVERYWHERE,
	rankingQuery,
	toClubRankingPage,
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

/**
 * One page of a club's ranking of its members, from `GET clubs/{code}/rankings`
 * (`list_club_rankings`, backend ADR 0175), best first, `offset` entries in. The backend decides who
 * is listed, with the same answer for everyone. It shares one limit with the lists of members and
 * matches: 30 reads a minute and 300 a day for each account. Throws an `AppError` on any failure.
 */
export async function listClubRankings(
	club: string,
	format: RankingFormat,
	offset: number,
	{ api = appApi }: ApiOption = {}
): Promise<RankingPage> {
	const query = rankingQuery(format, EVERYWHERE, offset);
	const dto = await unwrap(
		api.open.GET('/api/v1/clubs/{code}/rankings', { params: { path: { code: club }, query } })
	);
	return toClubRankingPage(dto);
}
