/**
 * The one read of `GET me/player` that is out (frontend#864). As a page opens, the nav, the page and
 * its settings all need the player at once, so they share one request. It is not a cache: the read
 * can be joined only while it is out and until the code that waited for it has run.
 */
import { untrack } from 'svelte';
import {
	api as appApi,
	toAppError,
	unwrap,
	type Api,
	type ApiOption,
	type OpenComponents
} from '#lib/api/index.js';
import { session, type AccountMark } from '#lib/features/auth/index.js';

type MyPlayerOut = OpenComponents['schemas']['MyPlayerOut'];

export type OwnReadOptions = ApiOption & {
	/** Ask the backend again, whatever is out: for Try again, and after something changed. */
	fresh?: boolean;
};

type OwnRead = {
	api: Api;
	/** Who was signed in when it was sent, and how many sign outs had begun or ended. */
	account: AccountMark;
	signOuts: number;
	answer: Promise<MyPlayerOut>;
};

let out: OwnRead | null = null;

/** Only a read sent for the account here now, with no sign out begun since. */
const joinable = (read: OwnRead, api: Api): boolean =>
	read.api === api && session.isCurrent(read.account) && read.signOuts === session.signOutRevision;

async function send(api: Api): Promise<MyPlayerOut> {
	// Untracked: an effect that reads the player must not run again when the session changes.
	const wasSignedIn = untrack(() => session.isSignedIn);
	const sent = session.mark();
	const player = await unwrap(api.open.GET('/api/v1/me/player'));
	// The account it was sent for has left, so the answer is nobody's here.
	if (wasSignedIn && !session.isCurrent(sent)) {
		throw toAppError(undefined, new Response(null, { status: 401 }));
	}
	return player;
}

/**
 * `GET me/player`, joining the read that is out when it is for the same account. Throws an
 * `AppError`. A failed read is never joined after it failed, so the next call asks again. Every
 * caller still checks for itself that the answer is wanted, as it would for a read of its own.
 */
export function readOwnPlayer({
	api = appApi,
	fresh = false
}: OwnReadOptions = {}): Promise<MyPlayerOut> {
	if (!fresh && out && joinable(out, api)) return out.answer;
	const read: OwnRead = {
		api,
		account: session.mark(),
		signOuts: session.signOutRevision,
		answer: send(api)
	};
	out = read;
	const over = () => {
		if (out === read) out = null;
	};
	// The settings pages read once the code is known, which is right after this answer, before any
	// timer runs. So an answer can be joined until then.
	read.answer.then(() => setTimeout(over), over);
	return read.answer;
}

/** Let no later call join the read that is out, because what it answers may be old. */
export function forgetOwnPlayerRead(): void {
	out = null;
}

/** Send a change of the player. A read sent before it ended may be from before the change. */
export async function changeOwnPlayer<T>(change: () => Promise<T>): Promise<T> {
	forgetOwnPlayerRead();
	try {
		return await change();
	} finally {
		// A failed change too: one that got no answer may have been saved.
		forgetOwnPlayerRead();
	}
}
