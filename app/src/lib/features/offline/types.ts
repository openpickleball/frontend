import type { MatchCode } from '#lib/domain/index.js';
import type { NewReport } from '#lib/features/same-teams/index.js';

/**
 * What `POST matches/` takes. The queue keeps it exactly as the record form built it, and only the
 * player's Yes adds to `separate_from`. A match stored by an older version has no such list.
 */
export type MatchBody = Omit<NewReport, 'separate_from'> &
	Partial<Pick<NewReport, 'separate_from'>>;

/**
 * Why a queued match is not sent, so the player can see it and act.
 * - `invalid`: a 422 or 400. `fields` has the backend's messages by field, as the form keys them.
 * - `duplicate`: the match is already recorded and can't be another one. `code` is that match, when
 *   the backend named it.
 * - `again`: the same teams already have a match that day, so ask whether they played again
 *   (frontend#783). `earlier` holds those matches, the one No opens first. With `gone`, none of
 *   them stands any more, and the player decides whether to record it.
 * - `refused`: any other answer that sending again would not change, such as a 403 or 404.
 */
export type Problem = {
	kind: 'invalid' | 'duplicate' | 'refused' | 'again';
	message: string;
	fields: Record<string, string[]>;
	/** Set when the backend refused the match as played too long ago (`too_old`). */
	tooOld?: true;
	/** The match already recorded, on a `duplicate`. */
	code?: MatchCode;
	/** The matches to ask about, on an `again`. Codes only. */
	earlier?: MatchCode[];
	/**
	 * On an `again`: none of `earlier` stands any more, so the question is moot. The match is never
	 * sent by itself then: the player records it or deletes it (Brad's decision A, frontend#783).
	 */
	gone?: true;
};

/** One match kept on the device until the backend has it. */
export type QueuedMatch = {
	/** A random id, only for this device. */
	id: string;
	/** Whose queue this is: see `accountKey`. Never the email itself. */
	account: string;
	/** The player's own OPEN code when they recorded it, to put the form back for them. */
	own: string;
	body: MatchBody;
	/**
	 * The record form as the player filled it, with the names on the chips, so a refused match can
	 * be fixed without typing it again. Opaque here: the record form checks it before using it.
	 */
	form: unknown;
	/** When it was queued, as an ISO date and time. */
	queuedAt: string;
	/** Null while it waits to be sent. Set once the player has to act on it. */
	problem: Problem | null;
};
