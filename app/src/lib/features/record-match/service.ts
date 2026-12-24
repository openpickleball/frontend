/**
 * Recording a match: one read of that day's matches, then one `POST matches/`. The backend records the submitter's team
 * confirmation with the match (backend#197), so the match comes back pending on the other
 * team only.
 */
import { AppError, api, isAppError, unwrap, type ApiOption } from '#lib/api/index.js';
import { loadAccountState, session } from '#lib/features/auth/index.js';
import { offlineQueue } from '#lib/features/offline/index.js';
import { sendReport, type NewReport } from '#lib/features/same-teams/index.js';
import {
	duplicateMatchCode,
	groupIssues,
	toMatch,
	validateMatch,
	type Match,
	type MatchCode,
	type MatchInput,
	type PlayerCode
} from '#lib/domain/index.js';

/** Re-exported: the reader lives in the domain, where the offline queue reads it too. */
export { duplicateMatchCode };

export type SubmitResult = {
	/**
	 * The match as the create call returned it, with the submitter's team confirmed. A match
	 * cache can keep it under `match.code`.
	 */
	match: Match;
};

export type SubmitOptions = ApiOption & {
	/** The earlier reports the player said a new match is not. Only `submitMatch` sends them. */
	separateFrom?: readonly MatchCode[];
};

/**
 * What a send came to: the match, or the earlier matches of the same teams on that day to ask the
 * player about first, when nothing was recorded (frontend#783). `stopped` means that the player
 * signed out, or another account signed in, before it was sent: there is nobody to tell.
 */
export type SubmitAnswer = SubmitResult | { ask: Match[] } | { stopped: true };

/** Sends the form's match. Only a player's own new match ever asks. */
export type SubmitFn = (
	draft: MatchInput,
	own: PlayerCode,
	options?: SubmitOptions
) => Promise<SubmitAnswer>;

/** A problem found before sending anything, shaped like a 422 so a form maps it the same way. */
function localError(
	kind: AppError['kind'],
	code: string,
	message: string,
	fields: AppError['fields'] = {}
): AppError {
	return new AppError({ kind, status: null, code, message, fields });
}

/**
 * Create the match. The backend records `myCode`'s team confirmation with it. When players already
 * reported a match of the same teams on that day that `separateFrom` doesn't name, nothing is
 * created, and the answer is those matches, to ask the player about (`features/same-teams`). Nothing
 * is created either when the player signs out or the account changes before the match is sent.
 *
 * Throws an `AppError`: `validation` (with `fields`) for a 422 or a draft that breaks a score
 * rule, `duplicate` for a 409 about a match that can't be another one (see `duplicateMatchCode`), `network` when offline, and
 * `forbidden` if `myCode` is not one of the players (the backend refuses that with a 403
 * before it checks anything else, so it is caught here).
 */
export async function submitMatch(
	draft: MatchInput,
	myCode: PlayerCode,
	options: SubmitOptions = {}
): Promise<SubmitAnswer> {
	const { email, isSignedIn, signOutRevision } = session;
	// Only this device's state: the same account, and no sign out since the player pressed Record.
	const stillMine = () =>
		session.email === email &&
		session.isSignedIn === isSignedIn &&
		session.signOutRevision === signOutRevision;
	const body = newReport(draft, myCode, options.separateFrom);
	let result;
	try {
		result = await sendReport(body, { api: options.api, stillMine });
	} catch (cause) {
		// What failed is not news to whoever is here now, and their queue must not take the match.
		if (!stillMine()) return { stopped: true };
		throw cause;
	}
	if (result.kind === 'recorded') return { match: toMatch(result.created) };
	if (result.kind === 'stopped' || !stillMine()) return { stopped: true };
	return { ask: result.earlier };
}

/** The body of a player's own new match, which alone names the earlier reports it is not. */
function newReport(
	draft: MatchInput,
	myCode: PlayerCode,
	separateFrom: readonly MatchCode[] = []
): NewReport {
	return { ...checkedBody(draft, myCode), separate_from: [...separateFrom] };
}

/**
 * Keep the match on this device and send it when the connection is back (frontend#33). `form` is
 * the form as the player filled it, so a match the backend refuses can be put back to fix.
 * `separateFrom` goes with the match, so every later send names the same earlier reports. The
 * same checks as `submitMatch` run first, so only a match the backend could take is queued.
 * Resolves to the kept match, whose `id` follows it in the queue.
 * Rejects when the device can't store it: the match was not saved then.
 */
export async function queueMatch(
	draft: MatchInput,
	myCode: PlayerCode,
	form: unknown,
	separateFrom: readonly MatchCode[] = [],
	queue: Pick<typeof offlineQueue, 'add'> = offlineQueue
): Promise<{ id: string }> {
	const body = newReport(draft, myCode, separateFrom);
	return queue.add({ own: myCode, body, form });
}

/**
 * Correct a pending or disputed match with no event (`POST matches/{code}/correction`,
 * backend#267). Send the whole corrected match, with the same two teams in either order. The
 * backend voids the old match and returns the correction: a new match with a new code, pending,
 * with `myCode`'s team confirmation already recorded.
 *
 * Throws an `AppError` like `submitMatch`, plus `not_found` (404) for a match with an event or a
 * club, a match the player did not play in, or other teams, and `conflict` (409) for a match that
 * is confirmed or voided. A 403 is only ever the CSRF check.
 */
export async function correctMatch(
	code: MatchCode,
	draft: MatchInput,
	myCode: PlayerCode,
	options: SubmitOptions = {}
): Promise<SubmitResult> {
	const client = options.api ?? api;
	const body = checkedBody(draft, myCode);
	const corrected = await unwrap(
		client.open.POST('/api/v1/matches/{code}/correction', { params: { path: { code } }, body })
	);
	return { match: toMatch(corrected) };
}

/**
 * Settle a dispute on an Event match as its organizer by correcting it
 * (`POST matches/{code}/dispute-correction`). Send the whole corrected match, with the same two
 * teams, and why. The organizer is not a player, so there is no player check. `reason` is kept in
 * the match's record, which can't be erased. The backend voids the disputed match and returns the
 * correction, a new match with a new code, confirmed.
 *
 * Throws an `AppError` like `correctMatch`: `conflict` (409) when the match is no longer
 * disputed, `not_found` (404) for anyone the backend doesn't let settle it, or a Club that hasn't
 * consented (it reads the memberships again first), `validation` for a 422, and `forbidden` with
 * `mfa_required` without two-factor. Never queued: it needs a connection.
 */
export async function correctDisputedMatch(
	code: MatchCode,
	draft: MatchInput,
	reason: string,
	options: SubmitOptions = {}
): Promise<SubmitResult> {
	return correctAsOrganizer(
		'/api/v1/matches/{code}/dispute-correction',
		code,
		draft,
		reason,
		options
	);
}

/**
 * Settle the dispute of an organizer's void by recording the right result
 * (`POST matches/{code}/void-dispute/correction`, backend ADR 0131). As `correctDisputedMatch`, with
 * the same refusals, but the match was voided already: it stays voided, and the answer is a new
 * match with a new code, confirmed. A 409 `conflict` means no dispute of the void is open.
 */
export async function correctDisputedVoid(
	code: MatchCode,
	draft: MatchInput,
	reason: string,
	options: SubmitOptions = {}
): Promise<SubmitResult> {
	return correctAsOrganizer(
		'/api/v1/matches/{code}/void-dispute/correction',
		code,
		draft,
		reason,
		options
	);
}

/** The one call behind both organizer corrections. A 404 reads the memberships again first. */
async function correctAsOrganizer(
	path:
		'/api/v1/matches/{code}/dispute-correction' | '/api/v1/matches/{code}/void-dispute/correction',
	code: MatchCode,
	draft: MatchInput,
	reason: string,
	options: SubmitOptions
): Promise<SubmitResult> {
	const client = options.api ?? api;
	const body = { ...checkedBody(draft, null), reason };
	try {
		const corrected = await unwrap(client.open.POST(path, { params: { path: { code } }, body }));
		return { match: toMatch(corrected) };
	} catch (error) {
		if (isAppError(error) && error.status === 404) await loadAccountState({ api: client });
		throw error;
	}
}

/**
 * The request body of a match the sender need not play in, once the draft passes the score rules.
 * Throws the same `validation` error as `submitMatch` for one that doesn't.
 */
export const matchBody = (draft: MatchInput) => checkedBody(draft, null);

/**
 * The request body, once the draft passes the score rules and `myCode` is one of the players.
 * `myCode` is null for an organizer's correction, which has no player check.
 */
function checkedBody(draft: MatchInput, myCode: PlayerCode | null) {
	const checked = validateMatch(draft);
	if (!checked.ok) {
		throw localError(
			'validation',
			'invalid_match',
			'Check the highlighted fields.',
			groupIssues(checked.error)
		);
	}
	const valid = checked.value;
	if (myCode !== null && !valid.teamA.includes(myCode) && !valid.teamB.includes(myCode)) {
		throw localError(
			'forbidden',
			'not_a_player',
			'You must be one of the players to record a match.'
		);
	}
	return {
		format: valid.format,
		played_on: valid.playedOn,
		team_a: [...valid.teamA],
		team_b: [...valid.teamB],
		games: valid.games.map((g) => ({ team_a: g.teamA, team_b: g.teamB })),
		best_of: valid.bestOf,
		game_target: valid.gameTarget,
		scoring_type: valid.scoringType,
		// Always both: a correction that leaves the cap out keeps the old one.
		win_by: valid.winBy,
		score_cap: valid.scoreCap
	};
}
