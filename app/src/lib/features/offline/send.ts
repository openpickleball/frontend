import { ACCOUNT_CHANGED, AGREEMENTS_REQUIRED, MFA_REQUIRED, isAppError } from '#lib/api/index.js';
import { duplicateMatchCode, toMatch, type Match } from '#lib/domain/index.js';
import { sendReport, type SendOptions } from '#lib/features/same-teams/index.js';
import type { MatchBody, Problem } from './types.js';

/**
 * What one send of a queued match came to.
 * - `sent`: the backend recorded it (2xx). `match` is null only if the answer could not be read.
 * - `ask`: nothing was sent. The same teams already have a match that day, often this same one
 *   sent before the connection dropped. Only the player can tell (frontend#783).
 * - `stopped`: nothing was sent, because the queue shows another account or nobody by now, or
 *   another account is signed in in this browser (`ACCOUNT_CHANGED`). It waits for its own player.
 * - `refused`: sending again would get the same answer. The player has to see it.
 * - `signin`: a 401. Keep it and send it once the player signs in again.
 * - `mfa`: a 403 `mfa_required`. Keep it and send it once the session passes two-factor.
 * - `agreements`: a 403 `agreements_required`. Keep it and send it once the player accepts the
 *   new Terms of Service or Privacy Policy (backend ADR 0082).
 * - `retry`: no answer, a 5xx, a 429 or a CSRF failure. Keep it and try later.
 */
export type SendOutcome =
	| { kind: 'sent'; match: Match | null }
	| { kind: 'ask'; earlier: Match[] }
	| { kind: 'stopped' }
	| { kind: 'refused'; problem: Problem }
	| { kind: 'signin' }
	| { kind: 'mfa' }
	| { kind: 'agreements' }
	| { kind: 'retry'; offline: boolean };

export const REFUSED_MESSAGE =
	"We couldn't record this match. You can only record a match you played in.";
export const DUPLICATE_MESSAGE = 'This match was already recorded. Look for it in your matches.';
export const ALREADY_THERE_MESSAGE = "OPEN already has this match, so it wasn't sent again.";
export const INVALID_MESSAGE = "Some details weren't accepted.";

/** Map a failed send onto what the queue does with it. */
export function outcomeOf(error: unknown): SendOutcome {
	if (!isAppError(error)) return { kind: 'retry', offline: false };
	if (error.code === ACCOUNT_CHANGED) return { kind: 'stopped' };
	switch (error.kind) {
		case 'network':
			return { kind: 'retry', offline: true };
		case 'server':
		case 'throttled':
		case 'csrf':
			return { kind: 'retry', offline: false };
		case 'unauthenticated':
			return { kind: 'signin' };
		case 'duplicate': {
			const code = duplicateMatchCode(error);
			return {
				kind: 'refused',
				problem: code
					? { kind: 'duplicate', message: ALREADY_THERE_MESSAGE, fields: {}, code }
					: { kind: 'duplicate', message: DUPLICATE_MESSAGE, fields: {} }
			};
		}
		case 'validation':
			return {
				kind: 'refused',
				problem: {
					kind: 'invalid',
					message: Object.keys(error.fields).length > 0 ? INVALID_MESSAGE : error.message,
					fields: error.fields,
					...(error.fieldCodes?.played_on?.includes('too_old') ? { tooOld: true } : {})
				}
			};
		case 'forbidden':
			// Not a refusal of the match: the session needs two-factor first. Sending later works.
			if (error.code === MFA_REQUIRED) return { kind: 'mfa' };
			// Nor is a hold for new agreement versions: sending after the accept works.
			if (error.code === AGREEMENTS_REQUIRED) return { kind: 'agreements' };
			return {
				kind: 'refused',
				problem: { kind: 'refused', message: REFUSED_MESSAGE, fields: {} }
			};
		default:
			// not_found, conflict: the backend's answer won't change by sending again.
			return { kind: 'refused', problem: { kind: 'refused', message: error.message, fields: {} } };
	}
}

/** Send one queued match, unless the player has to be asked first. Never throws. */
export async function sendQueued(body: MatchBody, options: SendOptions = {}): Promise<SendOutcome> {
	let result;
	try {
		result = await sendReport({ ...body, separate_from: body.separate_from ?? [] }, options);
	} catch (error) {
		return outcomeOf(error);
	}
	if (result.kind !== 'recorded') return result;
	try {
		return { kind: 'sent', match: toMatch(result.created) };
	} catch {
		// The backend has it. A match we can't read is still sent.
		return { kind: 'sent', match: null };
	}
}
