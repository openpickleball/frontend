import type { components } from '../../api/generated/open';
import { openHttp as http } from '../http';
import { unauthorized, validationError } from '../responses';
import type { FieldIssue, MockStore } from '../store';
import {
	CLOSE_GAME_MARGIN,
	countedMatches,
	lostBy,
	shown,
	streaks,
	summaryMatch,
	wonBy
} from './insights-summary';

type Schemas = components['schemas'];
type HistoryRow = Schemas['RatingHistoryItemOut'];

/** `RECAP_MINIMUM` in the backend's `apps/insights/recap.py`: under it, plain counts only. */
const RECAP_MINIMUM = 5;

const yearOf = (date: string) => Number(date.slice(0, 4));

/** The `year` of the query, or why it is refused. */
function yearParam(raw: string | null): number | FieldIssue {
	const issue = (code: string, message: string) => ({ field: 'query.year', code, message });
	if (raw === null) return issue('missing', 'Field required');
	if (!/^[+-]?\d+$/.test(raw.trim())) {
		return issue(
			'int_parsing',
			'Input should be a valid integer, unable to parse string as an integer'
		);
	}
	const year = Number(raw);
	if (year < 1) return issue('greater_than_equal', 'Input should be greater than or equal to 1');
	if (year > 9999) return issue('less_than_equal', 'Input should be less than or equal to 9999');
	return year;
}

/** `StoredRatingOut`: the row's rating, without its match, its change or its format. */
function stored(row: HistoryRow): Schemas['StoredRatingOut'] {
	return {
		rating: row.rating,
		reliability: row.reliability,
		reliability_level: row.reliability_level,
		established: row.established,
		provisional: row.provisional,
		official: row.official,
		demonstration: row.demonstration,
		spec_version: row.spec_version,
		recorded_at: row.recorded_at
	};
}

/**
 * `year_ratings` in the backend's `apps/ratings/year_ratings.py`: the newest rating of the year and
 * the newest before it, or the year's first for a player first rated in it. `rows` is newest first,
 * and `counted` the player's confirmed matches with no open hold.
 *
 * Two simpler rules, because the fixtures' rows have no `last_played` and no number of matches: a
 * row is placed by `recorded_at`, and only a live update's own match is checked against `counted`.
 */
export function yearRatings(
	rows: readonly HistoryRow[],
	year: number,
	counted: readonly { code: string; format: string; playedOn: string }[]
): Schemas['YearRatingOut'][] {
	const holds = (row: HistoryRow) =>
		row.kind !== 'live_update' || counted.some((match) => match.code === row.match);
	return (['singles', 'doubles'] as const).flatMap((format) => {
		const own = rows.filter((row) => row.rating_format === format);
		const inYear = own.filter((row) => yearOf(row.recorded_at) === year);
		const after = inYear[0];
		if (!after || after.kind === 'removed' || !holds(after)) return [];
		const answer = (before: HistoryRow | null, first_rated: boolean) => [
			{ rating_format: format, first_rated, before: before && stored(before), after: stored(after) }
		];
		const earlier = own.find((row) => yearOf(row.recorded_at) < year);
		if (earlier && earlier.kind !== 'removed') {
			if (holds(earlier)) return answer(earlier, false);
			// There was a rating before the year, but none stored is right.
			if (counted.some((match) => match.format === format && yearOf(match.playedOn) < year)) {
				return [];
			}
		}
		const first = inYear.findLast((row) => row.kind !== 'removed' && holds(row))!;
		return answer(first === after ? null : first, true);
	});
}

/** The counted doubles matches with the partner played with most, or null with no partner. */
function mostTogether(partners: readonly string[]): number | null {
	const counts = new Map<string, number>();
	for (const partner of partners) counts.set(partner, (counts.get(partner) ?? 0) + 1);
	return counts.size === 0 ? null : Math.max(...counts.values());
}

/** `season_recap`: the player's own counted matches of one year, singles and doubles together. */
function seasonRecap(
	store: MockStore,
	account: { email: string },
	year: number
): Schemas['SeasonRecapOut'] {
	const code = store.playerOfAccount(account.email)?.code;
	const counted = countedMatches(store, code);
	const played = counted.filter(({ match }) => yearOf(match.playedOn) === year);
	const part = shown(played.length, RECAP_MINIMUM);
	const games = played.flatMap((one) => one.games);
	const doubles = played.filter(({ match }) => match.format === 'doubles');
	const together = mostTogether(
		doubles.flatMap((one) => one.own.filter((player) => player !== code))
	);
	const rows =
		code && part.state === 'ready'
			? (store.ratingHistoryFor(code, account.email, Infinity, 0)?.items ?? [])
			: [];
	return {
		year,
		...part,
		matches_played: played.length,
		days_played: new Set(played.map(({ match }) => match.playedOn)).size,
		best_win_streak: streaks(played.map((one) => summaryMatch(one).result)).best_win,
		close_games: {
			won: wonBy(games, CLOSE_GAME_MARGIN),
			lost: lostBy(games, CLOSE_GAME_MARGIN)
		},
		partner:
			together === null ? null : { matches_together: together, doubles_matches: doubles.length },
		ratings: yearRatings(
			rows,
			year,
			counted.map(({ match }) => match)
		)
	};
}

/**
 * `GET me/insights/recap`, after `get_my_season_recap` in the backend (backend#770): one calendar
 * year of the signed-in account's own confirmed matches with no open hold, by the date played, with
 * its ratings before and after. An account with no player gets the empty recap. Placed after the OPEN handlers,
 * so their gates run first.
 */
export function createSeasonRecapHandlers(store: MockStore) {
	return [
		http.get('/api/v1/me/insights/recap', ({ request, response }) => {
			const account = store.currentAccount();
			if (!account) return response.untyped(unauthorized());
			const year = yearParam(new URL(request.url).searchParams.get('year'));
			if (typeof year === 'object') return response.untyped(validationError([year]));
			return response(200).json(seasonRecap(store, account, year), {
				headers: { 'Cache-Control': 'no-store' }
			});
		})
	];
}
