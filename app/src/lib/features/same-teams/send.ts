import {
	api as appApi,
	isAppError,
	unwrap,
	type ApiOption,
	type OpenComponents
} from '#lib/api/index.js';
import {
	MAX_SEPARATE_FROM,
	askCap,
	duplicateMatchCode,
	isEarlierReport,
	orderEarlier,
	toMatch,
	type Match,
	type MatchCode,
	type Report
} from '#lib/domain/index.js';
import { findEarlierReports, readOrServer } from './earlier.js';

/** A player's own new match, as `POST matches/` takes it. `separate_from` names earlier reports. */
export type NewReport = OpenComponents['schemas']['MatchSubmitIn'];

export type SendOptions = ApiOption & {
	/**
	 * Is this still the player who sent it? Asked after the read and right before the post. When it
	 * isn't, nothing is sent, so a match never goes out after a sign out or as another account.
	 */
	stillMine?: () => boolean;
};

export type SendResult =
	/** The API recorded the match. `created` is its answer, unmapped. */
	| { kind: 'recorded'; created: OpenComponents['schemas']['MatchOut'] }
	/**
	 * Nothing was recorded: ask the player whether the same teams played again. `earlier` holds the
	 * reports that are not named yet, the ones with the same scores first, then the newest.
	 */
	| { kind: 'ask'; earlier: Match[] }
	/** Nothing was sent: `stillMine` said that the player left. */
	| { kind: 'stopped' };

/**
 * Send a player's own new match, unless the player has to be asked first (frontend#783, backend ADR
 * 0148). The only code that posts one. It never adds a code to `separate_from`: only the player's
 * Yes does.
 *
 * It reads the player's matches on that day first. When that read fails, nothing is sent: a second
 * report sent blind can put both matches on hold. The read and the post are two steps, so another
 * player's report can arrive in between. The 409 it can cause asks the same question.
 *
 * An `ask` names no more matches than the match can still name (`askCap`), so a Yes names every
 * one it showed.
 *
 * Throws an `AppError`. `duplicate` means the match is already recorded and can't be another one:
 * an organizer or an app sent it, it is already named, or no more can be named.
 */
export async function sendReport(
	body: NewReport,
	{ api = appApi, stillMine = () => true }: SendOptions = {}
): Promise<SendResult> {
	const own = reportOfBody(body);
	const named = body.separate_from;
	const mayNameMore = named.length < MAX_SEPARATE_FROM;
	// Once no more can be named, asking again would never end.
	const earlier = mayNameMore
		? (await findEarlierReports({ ...own, format: body.format }, { api })).filter(
				(match) => !named.includes(match.code)
			)
		: [];
	if (!stillMine()) return { kind: 'stopped' };
	// Yes names every match it was shown, so ask about no more than the match can still name.
	if (earlier.length > 0) {
		const asks = orderEarlier(earlier, own).slice(0, askCap(named as MatchCode[]));
		return { kind: 'ask', earlier: asks };
	}
	try {
		const created = await unwrap(api.open.POST('/api/v1/matches/', { body }));
		return { kind: 'recorded', created };
	} catch (cause) {
		const code = isAppError(cause) ? duplicateMatchCode(cause) : null;
		if (!code || !mayNameMore || named.includes(code)) throw cause;
		const existing = await readMatch(code, { api });
		if (!existing || !isEarlierReport(existing, own)) throw cause;
		return { kind: 'ask', earlier: [existing] };
	}
}

/** The match a 409 named, or null when the player can't open it. */
async function readMatch(code: MatchCode, { api = appApi }: ApiOption): Promise<Match | null> {
	const path = { code };
	const read = unwrap(api.open.GET('/api/v1/matches/{code}', { params: { path } }));
	return readOrServer(
		read.then(toMatch, (cause: unknown) => {
			if (isAppError(cause) && cause.kind === 'not_found') return null;
			throw cause;
		})
	);
}

/**
 * A match to send in the shape the rules compare. A queued match comes from the device's storage, so
 * a part may be missing: it then matches no report, and the API refuses the match.
 */
export function reportOfBody(
	body: Partial<Pick<NewReport, 'team_a' | 'team_b' | 'played_on' | 'games'>>
): Report {
	return {
		teamA: body.team_a ?? [],
		teamB: body.team_b ?? [],
		playedOn: body.played_on ?? '',
		games: (body.games ?? []).map((game) => ({ teamA: game.team_a, teamB: game.team_b }))
	};
}
