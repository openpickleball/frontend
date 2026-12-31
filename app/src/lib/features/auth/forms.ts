import { AppError, isAppError, waitText } from '#lib/api/index.js';

/** The first message for each field, from a Zod result's `issues`. */
export function issueMessages(
	issues: readonly { path: readonly PropertyKey[]; message: string }[]
): Record<string, string> {
	const messages: Record<string, string> = {};
	for (const issue of issues) {
		const name = String(issue.path[0] ?? '');
		if (name && !(name in messages)) messages[name] = issue.message;
	}
	return messages;
}

/** The first message for each field, from an `AppError`. */
export function serverMessages(error: AppError): Record<string, string> {
	const messages: Record<string, string> = {};
	for (const [name, list] of Object.entries(error.fields)) {
		if (list[0]) messages[name] = list[0];
	}
	return messages;
}

/** Anything thrown by a service, as an `AppError`. Other errors become a plain server error. */
export function asAppError(cause: unknown): AppError {
	if (cause instanceof AppError) return cause;
	if (isAppError(cause)) return new AppError(cause);
	return new AppError({
		kind: 'server',
		status: null,
		code: 'unexpected',
		message: 'Something went wrong. Try again.',
		fields: {},
		cause
	});
}

/** Move focus to the first field in `order` that has an error, once the page has updated. */
export function focusFirstError(errors: Record<string, string>, order: string[], prefix: string) {
	const name = order.find((field) => errors[field]);
	if (!name) return;
	queueMicrotask(() => document.getElementById(`${prefix}-${name}`)?.focus());
}

/**
 * Too many attempts. `toAppError` gives every limit the `throttled` kind: a 429, which is also how
 * the backend's sign-in lockout answers now (allauth's bare `{"status":429}`, backend ADR 0047),
 * and the older lockout form, a 400 with code `too_many_login_attempts`, which is still handled.
 */
export function isThrottled(error: AppError): boolean {
	return error.kind === 'throttled';
}

/** What the sign-in form says when sign-in is paused. */
export type LockoutMessage = { title: string; detail: string };

/**
 * The sign-in lockout, in plain words (backend ADR 0047). It names no number of tries, so it
 * stays true if the limits change. Without a `retryAfter` (allauth's 429 sends none), it gives the
 * longest wait, an hour. Either way it offers the reset, which clears the lockout for the address.
 */
export function lockoutMessage(error: AppError): LockoutMessage {
	const why = 'This happens after too many wrong passwords.';
	if (error.retryAfter === undefined) {
		return {
			title: 'Sign-in is paused for now.',
			detail: `${why} It can last a while, up to an hour. Reset your password to sign in right away.`
		};
	}
	return {
		title: 'Sign-in is paused for now.',
		detail: `${why} Try again ${waitText(error.retryAfter)}, or reset your password to sign in right away.`
	};
}

/**
 * The two-factor stage and the reauthentication prompt answer 429 after too many failed tries for
 * the account (backend `LockoutAnswers429`, allauth's `login_failed` limits). It says how long
 * when the backend said so, else that it can last up to an hour.
 */
export function failedTriesMessage(error: AppError): LockoutMessage {
	return {
		title: 'Too many failed tries.',
		detail:
			error.retryAfter === undefined
				? 'Try again later. It can last up to an hour.'
				: `Try again ${waitText(error.retryAfter)}.`
	};
}

/**
 * A passkey sign-in answers 429 after too many tries from one network (allauth's
 * `webauthn_login` limit, 10 a minute for each address). A password reset does not clear it.
 */
export const PASSKEY_SIGN_IN_LIMIT: LockoutMessage = {
	title: 'Too many passkey tries from this network.',
	detail: 'Wait a minute, then try again.'
};

/**
 * The longest code from the app the field takes: 6 digits, plus the one space apps show in the
 * middle (`123 456`), which `parseMfaCode` drops.
 */
export const TOTP_INPUT_MAX_LENGTH = 7;

/** Which code the player types: from the authenticator app, or a recovery code. */
export type CodeKind = 'totp' | 'recovery';

type CodeParse =
	| { success: true; data: { code: string } }
	| { success: false; error: { issues: { path: string[]; message: string }[] } };

/**
 * Check a two-factor code before it is sent. A code from the app is 6 digits (spaces are
 * dropped, as apps show `123 456`). A recovery code only needs to be there: the backend checks it.
 */
export function parseMfaCode(raw: string, kind: CodeKind): CodeParse {
	const code = kind === 'totp' ? raw.replace(/\s+/g, '') : raw.trim();
	const fail = (message: string): CodeParse => ({
		success: false,
		error: { issues: [{ path: ['code'], message }] }
	});
	if (kind === 'totp' && !/^\d{6}$/.test(code))
		return fail('Enter the 6-digit code from your app.');
	if (code === '') return fail('Enter a recovery code.');
	return { success: true, data: { code } };
}

/**
 * What a new player reads before they make an account. It agrees with the pilot notice (`PILOT.md`
 * in the organization's `.github` repository) and the Privacy Policy.
 */
export const MATCHES_ARE_PERMANENT = 'Matches are permanent, even if you delete your account.';

/**
 * For a player who must verify their email on the way to a player's profile (frontend#896) or a club's
 * page (frontend#993).
 */
export const PAGE_AFTER_EMAIL = {
	player:
		"To see the player's profile, come back to this page to sign in. You can also open their link again.",
	club: 'To see the club, come back to this page to sign in. You can also open its link again.'
};

/** For a player who must verify their email on the way to an organizer's or a club's invite. */
export const INVITE_IN_EMAIL =
	'Your invite is not lost: once you are signed in, you can open it again from its email.';
