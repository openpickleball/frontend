import { api as appApi, unwrap, type ApiOption, type OpenComponents } from '#lib/api/index.js';

/** Why a player reports an organizer, as the schema lists the reasons. */
export type OrganizerReportReason = OpenComponents['schemas']['OrganizerReportReason'];

/** The report the backend made: the organizer's code, the reason and when. It never names the reporter. */
export type OrganizerReport = OpenComponents['schemas']['OrganizerReportOut'];

/**
 * Report a verified organizer to OPEN Moderators, with one reason and no free text. Throws an
 * `AppError`: 404 for an organizer that is not verified (or an account with no player), 409 while
 * the account's earlier report on it is open, 429 past the account's few reports a day.
 */
export async function reportOrganizer(
	organizer: string,
	reason: OrganizerReportReason,
	{ api = appApi }: ApiOption = {}
): Promise<OrganizerReport> {
	return unwrap(
		api.open.POST('/api/v1/organizers/{code}/reports', {
			params: { path: { code: organizer } },
			body: { reason }
		})
	);
}
