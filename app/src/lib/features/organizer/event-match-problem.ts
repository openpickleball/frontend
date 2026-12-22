import { MFA_REQUIRED, isAppError, waitText } from '#lib/api/index.js';
import { session } from '#lib/features/auth/index.js';
import { SETTLE_DUPLICATE_MESSAGE } from '#lib/features/record-match/index.js';
import { tooManyRequests } from './copy.js';
import {
	ADD_NOT_FOUND,
	ALREADY_CHANGED,
	CHANGES_CLOSED,
	CHANGES_IN_TRIAL,
	CHANGE_NOT_FOUND,
	MATCH_IN_TRIAL,
	MAYBE_SAVED
} from './event-match-copy.js';
import { VoidNotSent } from './services.js';
import {
	ALREADY_VOIDING,
	MAYBE_STARTED,
	UPLOADS_CLOSED,
	VOID_NOT_FOUND,
	VOID_NOT_SENT
} from './upload-copy.js';

export type ChangeProblem = {
	/**
	 * `stale`: sending again would fail the same way, and the match on screen may be out of date,
	 * so read it again. `final`: sending again would fail the same way. `retry`: it may go through.
	 */
	kind: 'stale' | 'final' | 'retry';
	text: string;
	/** Link to two-factor setup: the account has none. */
	twoFactorLink: boolean;
};

/**
 * Why a change of an Event's match did not go through. `add` adds a match, and `change` corrects
 * or voids one. A 422 on a field is the form's to show.
 */
export function changeProblem(cause: unknown, action: 'add' | 'change'): ChangeProblem {
	const problem = (kind: ChangeProblem['kind'], text: string, twoFactorLink = false) => ({
		kind,
		text,
		twoFactorLink
	});
	const adds = action === 'add';
	if (!isAppError(cause)) return problem('retry', MAYBE_SAVED);
	switch (cause.kind) {
		case 'network':
		case 'server':
			// The answer is lost, not the change: the backend may have saved it.
			return problem('retry', MAYBE_SAVED);
		case 'not_found':
			return adds ? problem('final', ADD_NOT_FOUND) : problem('stale', CHANGE_NOT_FOUND);
		case 'conflict':
			if (cause.code === 'organizer_trial') {
				return problem('final', adds ? CHANGES_IN_TRIAL : MATCH_IN_TRIAL);
			}
			if (cause.code === 'change_window_closed') return problem('final', CHANGES_CLOSED);
			return problem('stale', ALREADY_CHANGED);
		case 'duplicate':
			return problem('retry', SETTLE_DUPLICATE_MESSAGE);
		case 'throttled':
			return problem('retry', tooManyRequests(waitText(cause.retryAfter ?? null)));
	}
	if (cause.code === MFA_REQUIRED) {
		return problem('final', cause.message, session.mfaEnrolled === false);
	}
	return problem('retry', cause.message);
}

/** Why the void of a whole upload did not start. What a change of one match shares reads the same. */
export function uploadVoidProblem(cause: unknown): ChangeProblem {
	const problem = (kind: ChangeProblem['kind'], text: string) => ({
		kind,
		text,
		twoFactorLink: false
	});
	if (cause instanceof VoidNotSent) return problem('retry', VOID_NOT_SENT);
	if (!isAppError(cause)) return problem('retry', MAYBE_STARTED);
	switch (cause.kind) {
		case 'network':
		case 'server':
			return problem('retry', MAYBE_STARTED);
		case 'not_found':
			return problem('final', VOID_NOT_FOUND);
		case 'conflict':
			return cause.code === 'change_window_closed'
				? problem('final', UPLOADS_CLOSED)
				: problem('stale', ALREADY_VOIDING);
	}
	return changeProblem(cause, 'change');
}
