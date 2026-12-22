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
	]
]);
const UNKNOWN_SIGNED_IN: CallbackProblem = {
	title: "That didn't work.",
	detail:
		"It may have taken too long, or something went wrong on the way. You're still signed in to OPEN. If you were connecting an account, start again from Password and security."
};

/** The words for `code` when a sign-in failed and the player is signed in anyway. */
export const signedInProblem = (code: string): CallbackProblem =>
	SIGNED_IN.get(code) ?? UNKNOWN_SIGNED_IN;

/** The words for `code`. `connect`: the player was adding a way to sign in, not signing in. */
export function callbackProblem(code: string, connect: boolean): CallbackProblem {
	return connect ? (CONNECT.get(code) ?? UNKNOWN_CONNECT) : (LOGIN.get(code) ?? UNKNOWN_LOGIN);
}
