import {
	AGREEMENTS_REQUIRED,
	AppError,
	MFA_REQUIRED,
	api as appApi,
	isAppError,
	unwrap,
	type ApiOption,
	type OpenComponents
} from '#lib/api/index.js';
import {
	isEarlierReport,
	toMatchPage,
	type Match,
	type MatchFormat,
	type Report
} from '#lib/domain/index.js';

/** The largest page the API gives. One read is enough for almost every player. */
export const EARLIER_PAGE = 100;

/** The list's `count` is the API's word, so a wrong one must not keep the app asking forever. */
export const EARLIER_MAX_PAGES = 10;

/** Every state but voided. The order has no meaning to the API, and no other read uses it. */
const SHOW: OpenComponents['schemas']['MyMatchState'][] = [
	'confirmed',
	'waiting',
	'on-hold',
	'needs-you',
	'disputed'
];

/**
 * This read as the agreements hold names a background read (`watchAgreementsRequired`): when the
 * queue or the match page's note makes it, the page around it doesn't have to load again.
 */
export const EARLIER_READ = `/api/v1/me/matches?${SHOW.map((state) => `show=${state}`).join('&')}`;

/** Who plays, when, and the format, which narrows what the API lists. */
export type Lineup = Omit<Report, 'games'> & { format: MatchFormat };

/**
 * The reports players already made of a match between these two teams on this day, newest first,
 * whatever their scores. A match an organizer or an app sent is left out: no player can name it.
 *
 * Throws an `AppError`. A refusal that says something about the account or the connection keeps its
 * kind. Any other becomes `server`, so a failed read never looks like a refused match.
 */
export async function findEarlierReports(
	lineup: Lineup,
	{ api = appApi }: ApiOption = {}
): Promise<Match[]> {
	const found = new Map<string, Match>();
	for (let pages = 0; pages < EARLIER_MAX_PAGES; pages++) {
		const offset = pages * EARLIER_PAGE;
		const query = { show: SHOW, format: lineup.format, limit: EARLIER_PAGE, offset };
		const page = toMatchPage(
			await readOrServer(unwrap(api.open.GET('/api/v1/me/matches', { params: { query } })))
		);
		for (const match of page.items) {
			if (isEarlierReport(match, lineup)) found.set(match.code, match);
		}
		// The list is newest date first, so an older match ends the day.
		const past = page.items.some((match) => match.playedOn < lineup.playedOn);
		if (past || page.items.length === 0 || offset + page.items.length >= page.count) break;
	}
	return [...found.values()];
}

/** A read before or after sending a match. Its own refusals are not about that match. */
export async function readOrServer<T>(read: Promise<T>): Promise<T> {
	try {
		return await read;
	} catch (cause) {
		if (!isAppError(cause) || saysWhatToDo(cause)) throw cause;
		throw new AppError({
			kind: 'server',
			status: cause.status,
			code: cause.code,
			message: "We couldn't check your matches from that day. Try again in a moment.",
			fields: {},
			cause
		});
	}
}

function saysWhatToDo({ kind, code }: AppError): boolean {
	if (kind === 'forbidden') return code === MFA_REQUIRED || code === AGREEMENTS_REQUIRED;
	return kind !== 'validation' && kind !== 'not_found' && kind !== 'conflict';
}
