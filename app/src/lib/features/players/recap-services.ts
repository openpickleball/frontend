import { api as appApi, unwrap, type ApiOption } from '#lib/api/index.js';
import { nullOn404, toRecapCounts, toRecapRatings } from './services.js';
import type { EventRecap, MonthRecap } from './types.js';

/**
 * The recaps of a month and of an event (frontend#915). They always answer for the signed-in player,
 * whichever page asks, so only your own pages may ask. Everything is as sent. Not in `services.ts`,
 * which is part of what Home downloads first.
 */

/**
 * Your own recap of a calendar month, from `GET me/insights/recap/month` (`get_my_month_recap`).
 * `month` is from 1 to 12. Throws an `AppError` on a failure.
 */
export async function fetchMyMonthRecap(
	year: number,
	month: number,
	{ api = appApi }: ApiOption = {}
): Promise<MonthRecap> {
	const dto = await unwrap(
		api.open.GET('/api/v1/me/insights/recap/month', { params: { query: { year, month } } })
	);
	return {
		year: dto.year,
		month: dto.month,
		...toRecapCounts(dto),
		ratings: toRecapRatings(dto.ratings)
	};
}

/**
 * Your own recap of the event with this OPEN Code, from `GET me/insights/recap/events/{code}`
 * (`get_my_event_recap`). `null` on a 404, which the backend sends alike for an event that doesn't
 * exist and for one where you have no match to show. Throws an `AppError` for anything else.
 */
export async function fetchMyEventRecap(
	code: string,
	{ api = appApi }: ApiOption = {}
): Promise<EventRecap | null> {
	return nullOn404(async () => {
		const dto = await unwrap(
			api.open.GET('/api/v1/me/insights/recap/events/{code}', { params: { path: { code } } })
		);
		return { event: { code: dto.event.code, name: dto.event.name }, ...toRecapCounts(dto) };
	});
}
