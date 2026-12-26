import type { components } from '../../api/generated/open';
import { openHttp as http } from '../http';
import { unauthorized, validationError } from '../responses';
import type { FieldIssue, MockStore } from '../store';

type ActivityDayOut = components['schemas']['ActivityDayOut'];

const DAY_MS = 24 * 60 * 60 * 1000;
/** `ACTIVITY_MAX_DAYS` in the backend's `apps/insights/personal.py`, both ends included. */
const MAX_DAYS = 366;

const dateOf = (time: number) => new Date(time).toISOString().slice(0, 10);

/** The latest date it is now anywhere on Earth (UTC+14), as the backend's `latest_played_on`. */
const latestDate = () => dateOf(Date.now() + 14 * 60 * 60 * 1000);

/** A date from the query, null when it is left out, or the issue when it is not a date. */
function dateParam(params: URLSearchParams, name: string): string | null | FieldIssue {
	const value = params.get(name);
	if (value === null) return null;
	const time = /^\d{4}-\d{2}-\d{2}$/.test(value) ? Date.parse(`${value}T00:00:00Z`) : NaN;
	if (!Number.isNaN(time) && dateOf(time) === value) return value;
	return {
		field: `query.${name}`,
		code: 'date_from_datetime_parsing',
		message: 'Input should be a valid date'
	};
}

/** `activity_range`: the dates to answer for, or why the range is refused. */
function activityRange(
	start: string | null,
	end: string | null
): { start: string; end: string } | FieldIssue {
	const last = Date.parse(end ?? latestDate());
	const first = start === null ? last - (MAX_DAYS - 1) * DAY_MS : Date.parse(start);
	if (last < first) {
		return {
			field: 'query.end_date',
			code: 'end_before_start',
			message: 'The end date cannot be before the start date.'
		};
	}
	if ((last - first) / DAY_MS >= MAX_DAYS) {
		return {
			field: 'query.start_date',
			code: 'range_too_long',
			message: `Ask for at most a year (${MAX_DAYS} days) at a time.`
		};
	}
	return { start: dateOf(first), end: dateOf(last) };
}

/** The range a query asks for with `start_date` and `end_date`, or what is wrong with it. */
export function rangeParams(
	params: URLSearchParams
): { start: string; end: string } | FieldIssue[] {
	const start = dateParam(params, 'start_date');
	const end = dateParam(params, 'end_date');
	const issues = [start, end].filter((one) => typeof one === 'object' && one !== null);
	if (issues.length > 0) return issues;
	const range = activityRange(start as string | null, end as string | null);
	return 'field' in range ? [range] : range;
}

/**
 * `GET me/insights/activity`, after `get_my_activity` in the backend (backend#726): the signed-in
 * account's own matches that count on each day played, oldest first, singles and doubles together.
 * A match counts while it is confirmed and no hold keeps it, as in `player-stats.ts`. An account
 * with no player has none. Placed after the OPEN handlers, so their gates run first.
 */
export function createInsightsHandlers(store: MockStore) {
	return [
		http.get('/api/v1/me/insights/activity', ({ request, response }) => {
			const account = store.currentAccount();
			if (!account) return response.untyped(unauthorized());
			const range = rangeParams(new URL(request.url).searchParams);
			if (Array.isArray(range)) return response.untyped(validationError(range));

			const code = store.playerOfAccount(account.email)?.code;
			const counts = new Map<string, number>();
			for (const match of store.state.matches) {
				if (match.status !== 'confirmed' || match.hold || !code) continue;
				if (!match.teamA.includes(code) && !match.teamB.includes(code)) continue;
				if (match.playedOn < range.start || match.playedOn > range.end) continue;
				counts.set(match.playedOn, (counts.get(match.playedOn) ?? 0) + 1);
			}
			const days = [...counts]
				.map(([played_on, matches_played]): ActivityDayOut => ({ played_on, matches_played }))
				.sort((a, b) => a.played_on.localeCompare(b.played_on));
			return response(200).json(
				{ start_date: range.start, end_date: range.end, days },
				{ headers: { 'Cache-Control': 'no-store' } }
			);
		})
	];
}
