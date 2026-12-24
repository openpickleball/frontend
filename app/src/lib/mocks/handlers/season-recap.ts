import type { components } from '../../api/generated/open';
import { looseCode } from '../codes';
import { openHttp as http } from '../http';
import { notFound, unauthorized, validationError } from '../responses';
import type { FieldIssue, MockStore } from '../store';
import {
	CLOSE_GAME_MARGIN,
	countedMatches,
	lostBy,
	shown,
	streaks,
	summaryMatch,
	wonBy,
	type Side
} from './insights-summary';

type Schemas = components['schemas'];
type HistoryRow = Schemas['RatingHistoryItemOut'];

/** The minimums in the backend's `apps/insights/recap.py`: under them, plain counts only. */
const RECAP_MINIMUM = 5;
const MONTH_RECAP_MINIMUM = 3;
const EVENT_RECAP_MINIMUM = 2;

/** A period by how its dates start: `2026` for a year, `2026-09` for a month. */
const yearPeriod = (year: number) => String(year).padStart(4, '0');
const monthPeriod = (year: number, month: number) =>
	`${yearPeriod(year)}-${String(month).padStart(2, '0')}`;
/** Whether an ISO date is in the period, or before it. */
const within = (date: string, period: string) => date.startsWith(period);
const before = (date: string, period: string) => date.slice(0, period.length) < period;

/** A whole number of the query from 1 to `most`, or why it is refused. */
function numberParam(params: URLSearchParams, name: string, most: number): number | FieldIssue {
	const raw = params.get(name);
	const issue = (code: string, message: string) => ({ field: `query.${name}`, code, message });
	if (raw === null) return issue('missing', 'Field required');
	if (!/^[+-]?\d+$/.test(raw.trim())) {
		return issue(
			'int_parsing',
			'Input should be a valid integer, unable to parse string as an integer'
		);
	}
	const value = Number(raw);
	if (value < 1) return issue('greater_than_equal', 'Input should be greater than or equal to 1');
	if (value > most) {
		return issue('less_than_equal', `Input should be less than or equal to ${most}`);
	}
	return value;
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

type Counted = { code: string; format: string; playedOn: string };

/** `year_ratings` in the backend's `apps/ratings/year_ratings.py`. */
export const yearRatings = (
	rows: readonly HistoryRow[],
	year: number,
	counted: readonly Counted[]
) => ratingsAround(rows, yearPeriod(year), counted);

/**
 * `_ratings_around` in the same file, for a year or a month: the newest rating of the period and the
 * newest before it, or the period's first for a player first rated in it. `rows` is newest first,
 * and `counted` the player's confirmed matches with no open hold.
 *
 * Two simpler rules, because the fixtures' rows have no `last_played` and no number of matches: a
 * row is placed by `recorded_at`, and only a live update's own match is checked against `counted`.
 */
export function ratingsAround(
	rows: readonly HistoryRow[],
	period: string,
	counted: readonly Counted[]
): Schemas['YearRatingOut'][] {
	const holds = (row: HistoryRow) =>
		row.kind !== 'live_update' || counted.some((match) => match.code === row.match);
	return (['singles', 'doubles'] as const).flatMap((format) => {
		const own = rows.filter((row) => row.rating_format === format);
		const inPeriod = own.filter((row) => within(row.recorded_at, period));
		const after = inPeriod[0];
		if (!after || after.kind === 'removed' || !holds(after)) return [];
		const answer = (from: HistoryRow | null, first_rated: boolean) => [
			{ rating_format: format, first_rated, before: from && stored(from), after: stored(after) }
		];
		const earlier = own.find((row) => before(row.recorded_at, period));
		if (earlier && earlier.kind !== 'removed') {
			if (holds(earlier)) return answer(earlier, false);
			// There was a rating before the period, but none stored is right.
			if (counted.some((match) => match.format === format && before(match.playedOn, period))) {
				return [];
			}
		}
		const first = inPeriod.findLast((row) => row.kind !== 'removed' && holds(row))!;
		return answer(first === after ? null : first, true);
	});
}

/** The counted doubles matches with the partner played with most, or null with no partner. */
function mostTogether(partners: readonly string[]): number | null {
	const counts = new Map<string, number>();
	for (const partner of partners) counts.set(partner, (counts.get(partner) ?? 0) + 1);
	return counts.size === 0 ? null : Math.max(...counts.values());
}

/** `_counts`: what every recap says of its matches, singles and doubles together. */
function counts(played: readonly Side[], code: string | undefined, minimum: number) {
	const games = played.flatMap((one) => one.games);
	const doubles = played.filter(({ match }) => match.format === 'doubles');
	const together = mostTogether(
		doubles.flatMap((one) => one.own.filter((player) => player !== code))
	);
	return {
		...shown(played.length, minimum),
		matches_played: played.length,
		days_played: new Set(played.map(({ match }) => match.playedOn)).size,
		best_win_streak: streaks(played.map((one) => summaryMatch(one).result)).best_win,
		close_games: {
			won: wonBy(games, CLOSE_GAME_MARGIN),
			lost: lostBy(games, CLOSE_GAME_MARGIN)
		},
		partner:
			together === null ? null : { matches_together: together, doubles_matches: doubles.length }
	};
}

/** `season_recap` and `month_recap`: the counted matches of one period, with the ratings around it. */
function periodRecap(
	store: MockStore,
	account: { email: string },
	period: string,
	minimum: number
): Omit<Schemas['SeasonRecapOut'], 'year'> {
	const code = store.playerOfAccount(account.email)?.code;
	const counted = countedMatches(store, code);
	const recap = counts(
		counted.filter(({ match }) => within(match.playedOn, period)),
		code,
		minimum
	);
	const rows =
		code && recap.state === 'ready'
			? (store.ratingHistoryFor(code, account.email, Infinity, 0)?.items ?? [])
			: [];
	return {
		...recap,
		ratings: ratingsAround(
			rows,
			period,
			counted.map(({ match }) => match)
		)
	};
}

/** `event_recap`: the counted matches that name the event, or null with none. */
function eventRecap(
	store: MockStore,
	account: { email: string },
	raw: string
): Schemas['EventRecapOut'] | null {
	const code = store.playerOfAccount(account.email)?.code;
	const played = countedMatches(store, code).filter(
		({ match }) => match.event && looseCode(match.event.code) === looseCode(raw)
	);
	const event = played[0]?.match.event;
	if (!event) return null;
	return {
		event: { code: event.code, name: event.name },
		...counts(played, code, EVENT_RECAP_MINIMUM)
	};
}

/**
 * The recaps of the signed-in account's own confirmed matches with no open hold: `GET
 * me/insights/recap` after `get_my_season_recap` in the backend (backend#770), one calendar year by
 * the date played, with its ratings before and after, and after `get_my_month_recap` and
 * `get_my_event_recap` (backend#832), one month in the same way, and one event with no ratings. An
 * account with no player gets the empty season and month, and the 404 for an event. Placed after the
 * OPEN handlers, so their gates run first.
 */
export function createSeasonRecapHandlers(store: MockStore) {
	const init = { headers: { 'Cache-Control': 'no-store' } };
	return [
		http.get('/api/v1/me/insights/recap', ({ request, response }) => {
			const account = store.currentAccount();
			if (!account) return response.untyped(unauthorized());
			const year = numberParam(new URL(request.url).searchParams, 'year', 9999);
			if (typeof year === 'object') return response.untyped(validationError([year]));
			const recap = periodRecap(store, account, yearPeriod(year), RECAP_MINIMUM);
			return response(200).json({ year, ...recap }, init);
		}),
		http.get('/api/v1/me/insights/recap/month', ({ request, response }) => {
			const account = store.currentAccount();
			if (!account) return response.untyped(unauthorized());
			const params = new URL(request.url).searchParams;
			const year = numberParam(params, 'year', 9999);
			const month = numberParam(params, 'month', 12);
			if (typeof year === 'object' || typeof month === 'object') {
				return response.untyped(
					validationError([year, month].filter((one) => typeof one === 'object'))
				);
			}
			const recap = periodRecap(store, account, monthPeriod(year, month), MONTH_RECAP_MINIMUM);
			return response(200).json({ year, month, ...recap }, init);
		}),
		http.get('/api/v1/me/insights/recap/events/{code}', ({ params, response }) => {
			const account = store.currentAccount();
			if (!account) return response.untyped(unauthorized());
			const recap = eventRecap(store, account, params.code);
			return recap ? response(200).json(recap, init) : response.untyped(notFound());
		})
	];
}
