/**
 * What the player reads when a sign-in with a provider comes back with an `error` (backend ADR
 * 0151). The value itself is never shown: anything the app doesn't know gets the words of `unknown`.
 */
export type CallbackProblem = { title: string; detail: string };

const UNKNOWN_LOGIN: CallbackProblem = {
	title: "We couldn't finish the sign-in.",
	detail: 'It may have taken too long, or something went wrong on the way. Start again.'
};
const UNKNOWN_CONNECT: CallbackProblem = {
	title: "We couldn't connect the account.",
	detail:
		'It may have taken too long, or something went wrong on the way. Start again from Password and security.'
};

const LOGIN = new Map<string, CallbackProblem>([
	[
		// `SIGNUP_GONE`, never from the backend: no error, nobody signed in and nothing that waits. A
		// sign-up refused for age ends like this too, so don't say to start again.
		'signup_gone',
		{
			title: "There's no sign-in to finish here.",
			detail: "It may have ended, or it's already done."
		}
	],
	[
		'cancelled',
		{
			title: 'You stopped the sign-in.',
			detail: 'You can try again, or sign in another way.'
		}
	],
	[
		'denied',
		{
			title: "The sign-in wasn't allowed.",
			detail: 'The account you chose refused it. Try again, or sign in another way.'
		}
	],
	[
		'signup_closed',
		{
			title: "You can't create an account right now.",
			detail: 'If you have an OPEN account already, sign in to it the way you did before.'
		}
	],
	[
		'permission_denied',
		{
			title: "You can't sign in that way.",
			detail: 'Sign in another way.'
		}
	],
	[
		'connected_other',
		{
			title: 'That account is already connected to an OPEN account.',
			detail: 'Try again to sign in with it.'
		}
	],
	[
		'rate_limited',
		{
			title: 'Too many sign-ins right now.',
			detail: 'Wait a minute, then try again. You can also sign in another way.'
		}
	]
]);

const CONNECT = new Map<string, CallbackProblem>([
	[
		'cancelled',
		{
			title: 'Nothing was connected.',
			detail: 'You stopped before the end. You can try again from Password and security.'
		}
	],
	[
		'denied',
		{
			title: 'Nothing was connected.',
			detail: 'The account you chose refused it. You can try again from Password and security.'
		}
	],
	[
		'permission_denied',
		{
			title: 'Nothing was connected.',
			detail: 'You need to be signed in to OPEN first. Then connect it in Password and security.'
		}
	],
	[
		'reauthentication_required',
		{
			title: "Confirm it's you first.",
			detail:
				"Nothing was connected. Start again from Password and security, and we'll ask you to confirm."
		}
	],
	[
		'connected_other',
		{
			title: 'That account is already connected to another OPEN account.',
			detail: 'To use it here, sign in to that OPEN account and disconnect it there first.'
		}
	],
	[
		'rate_limited',
		{
			title: 'Nothing was connected.',
			detail:
				'There were too many tries. Wait a minute, then start again from Password and security.'
		}
	]
]);

/**
 * For a player who is signed in when a sign-in failed. A lost connect comes back as a sign-in that
 * failed with `unknown`, so these words are true for both, and none says that a connect was tried.
 */
const SIGNED_IN = new Map<string, CallbackProblem>([
	[
		'cancelled',
		{ title: 'You stopped before the end.', detail: "You're still signed in to OPEN." }
	],
	[
		'denied',
		{ title: 'The account you chose refused it.', detail: "You're still signed in to OPEN." }
	],
	[
		'signup_closed',
		{
			title: "You can't create an account right now.",
			detail: "You're already signed in to OPEN."
		}
	],
	[
		'permission_denied',
		{ title: "You can't sign in that way.", detail: "You're already signed in to OPEN." }
	],
	[
		'connected_other',
		{
			title: 'That account is already connected to an OPEN account.',
			detail: "You're already signed in to OPEN."
		}
	],
	[
		'rate_limited',
		{
			title: 'Too many tries right now.',
			detail: "You're still signed in to OPEN. Wait a minute, then try again."
		}
	]
]);
/**
 * A return that was reloaded or sent twice comes back as `unknown`, though the first one may have
 * signed the player in. So this says first that they are signed in, and never that it failed.
 */
const UNKNOWN_SIGNED_IN: CallbackProblem = {
	title: "You're signed in to OPEN.",
	detail:
		'Something went wrong on the way back, or it took too long. If you were connecting an account, check in Password and security whether it worked.'
};

/** The words for `code` when a sign-in failed and the player is signed in anyway. */
export const signedInProblem = (code: string): CallbackProblem =>
	SIGNED_IN.get(code) ?? UNKNOWN_SIGNED_IN;

/** The words for `code`. `connect`: the player was adding a way to sign in, not signing in. */
export function callbackProblem(code: string, connect: boolean): CallbackProblem {
	return connect ? (CONNECT.get(code) ?? UNKNOWN_CONNECT) : (LOGIN.get(code) ?? UNKNOWN_LOGIN);
}
