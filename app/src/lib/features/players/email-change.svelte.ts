import {
	endsSession,
	toAppError,
	waitText,
	type AppError,
	type ReauthMethod
} from '#lib/api/index.js';
import { canonicalEmailSchema } from '#lib/domain/index.js';
import {
	ReauthCancelled,
	cancelEmailChange,
	fetchPendingEmail,
	requestEmailChange,
	resendEmailChange,
	session,
	withReauth,
	type AccountMark
} from '#lib/features/auth/index.js';

/** The id of the Change email button, so focus can return to it. */
export const CHANGE_EMAIL_ID = 'change-email';

export type EmailChangeDeps = {
	fetchPending: () => Promise<string | null>;
	request: (email: string) => Promise<string>;
	resend: (email: string) => Promise<boolean>;
	cancel: (email: string) => Promise<void>;
	/**
	 * Run a call, asking the player to confirm it is them when the backend says so. `only` narrows
	 * the ways offered, when the backend lists any of them.
	 */
	reauth: <T>(call: () => Promise<T>, options?: { only?: readonly ReauthMethod[] }) => Promise<T>;
	/** The account signed in now, or `null` when nobody is. */
	account: () => string | null;
	/**
	 * The session the call was sent from has ended: send the player to sign in. `sent` is
	 * `session.mark()` from when it was sent, so the session signed in now is ended only if it is
	 * that one.
	 */
	onEnded: (sent: AccountMark) => void;
};

/**
 * allauth's refusal of a new address for an account with two-factor. The backend asks for a
 * two-factor step instead (backend ADR 0105), so it should never come back. If it does, the
 * player gets a plain message, not allauth's own.
 */
const BLOCKED_CODE = 'add_email_blocked';

/**
 * The ways to confirm a new address with two-factor on. The backend lists the password too, but
 * takes only a two-factor step, so the password would ask again every time (backend ADR 0105).
 * An account whose only way is the password still gets it (`withReauth`).
 */
const SEND_WITH: readonly ReauthMethod[] = ['passkey', 'code'];

export const SAME_ADDRESS = "That's the address you sign in with now. Enter a different one.";
/** For a player with no password, who signs in with a connected account. */
const SAME_ADDRESS_NO_PASSWORD = "That's your account's address now. Enter a different one.";
const BLOCKED = "We couldn't change your email. Try again.";

function signedInAccount(): string | null {
	return session.isSignedIn ? session.email : null;
}

/**
 * Changing the login email from Profile details. The backend sends a link to the new address, and
 * the login stays as it is until the player opens it (`account/email`, with allauth's
 * `ACCOUNT_CHANGE_EMAIL`). It asks for a recent reauthentication, which `withReauth` handles.
 * This only asks: the backend checks the address and decides who may change it.
 *
 * Each call notes the account signed in when it is sent. An answer that comes back after a
 * sign-out, or after another account signed in, changes nothing.
 */
export class EmailChangeStore {
	/** The new address waiting for its link, or null. */
	pending = $state<string | null>(null);
	/** True once the pending address is known, so the page does not offer a change too early. */
	loaded = $state(false);
	/** Is the form open? */
	open = $state(false);
	busy = $state<'send' | 'resend' | 'cancel' | null>(null);
	/** A message for the address field. */
	fieldError = $state('');
	/** Why something failed, when it is not about the field. */
	problem = $state('');
	/** What just happened, for a polite status: the link sent again, the change cancelled. */
	notice = $state('');

	#deps: EmailChangeDeps;
	#run = 0;

	constructor(deps: Partial<EmailChangeDeps> = {}) {
		this.#deps = {
			fetchPending: deps.fetchPending ?? (() => fetchPendingEmail()),
			request: deps.request ?? ((email) => requestEmailChange(email)),
			resend: deps.resend ?? ((email) => resendEmailChange(email)),
			cancel: deps.cancel ?? ((email) => cancelEmailChange(email)),
			reauth: deps.reauth ?? withReauth,
			account: deps.account ?? signedInAccount,
			onEnded: deps.onEnded ?? (() => {})
		};
	}

	/**
	 * Has the account changed since the call was sent? `mark` also catches the same player signing
	 * out and in again, whose new session an old answer must not touch either (frontend#609).
	 */
	#changed(sentBy: string | null, mark: AccountMark): boolean {
		const now = this.#deps.account();
		return now === null || now !== sentBy || !session.isCurrent(mark);
	}

	/** Read the pending address. A failed read leaves it unknown and says nothing. */
	async load(): Promise<void> {
		const run = ++this.#run;
		const sentBy = this.#deps.account();
		const mark = session.mark();
		try {
			const pending = await this.#deps.fetchPending();
			if (run !== this.#run || this.#changed(sentBy, mark)) return;
			this.pending = pending;
		} catch {
			if (run !== this.#run || this.#changed(sentBy, mark)) return;
		}
		this.loaded = true;
	}

	show(): void {
		this.open = true;
		this.clearMessages();
		this.notice = '';
	}

	hide(): void {
		this.open = false;
		this.clearMessages();
	}

	clearMessages(): void {
		this.fieldError = '';
		this.problem = '';
	}

	/** Say what a refused call means. `field` is true when the address field is the one asked. */
	#explain(cause: unknown, field: boolean, sent: AccountMark): void {
		const error: AppError = toAppError(cause);
		if (endsSession(error)) {
			this.#deps.onEnded(sent);
			return;
		}
		if (error.code === BLOCKED_CODE || error.fieldCodes?.email?.includes(BLOCKED_CODE)) {
			this.problem = BLOCKED;
		} else if (error.kind === 'throttled') {
			this.problem = `Too many tries. Try again ${waitText(error.retryAfter ?? null)}.`;
		} else if (field && error.fields.email?.[0]) {
			this.fieldError = error.fields.email[0];
		} else {
			this.problem = error.message;
		}
	}

	/** Ask for the change. True when the backend sent the link, so the caller can say so. */
	async send(raw: string): Promise<boolean> {
		if (this.busy) return false;
		const sentBy = this.#deps.account();
		const mark = session.mark();
		if (sentBy === null) return false;
		this.clearMessages();
		this.notice = '';
		const parsed = canonicalEmailSchema.safeParse(raw);
		if (!parsed.success) {
			this.fieldError = parsed.error.issues[0]?.message ?? '';
			return false;
		}
		if (parsed.data === sentBy.toLowerCase()) {
			this.fieldError = session.passwordless ? SAME_ADDRESS_NO_PASSWORD : SAME_ADDRESS;
			return false;
		}
		this.busy = 'send';
		try {
			const pending = await this.#deps.reauth(() => this.#deps.request(parsed.data), {
				only: SEND_WITH
			});
			if (this.#changed(sentBy, mark)) return false;
			this.pending = pending;
			this.open = false;
			return true;
		} catch (cause) {
			if (this.#changed(sentBy, mark) || cause instanceof ReauthCancelled) return false;
			this.#explain(cause, true, mark);
			return false;
		} finally {
			this.busy = null;
		}
	}

	/** Send the link again. It needs no reauthentication. */
	async resend(): Promise<boolean> {
		const address = this.pending;
		const sentBy = this.#deps.account();
		const mark = session.mark();
		if (this.busy || !address || sentBy === null) return false;
		this.clearMessages();
		this.notice = '';
		this.busy = 'resend';
		try {
			const sent = await this.#deps.resend(address);
			if (this.#changed(sentBy, mark)) return false;
			if (sent) {
				this.notice = `We sent the link again to ${address}.`;
			} else {
				this.problem = "We couldn't send the link again. Wait a minute and try again.";
			}
			return sent;
		} catch (cause) {
			if (!this.#changed(sentBy, mark)) this.#explain(cause, false, mark);
			return false;
		} finally {
			this.busy = null;
		}
	}

	/** Cancel the change. */
	async cancel(): Promise<boolean> {
		const address = this.pending;
		const sentBy = this.#deps.account();
		const mark = session.mark();
		if (this.busy || !address || sentBy === null) return false;
		this.clearMessages();
		this.notice = '';
		this.busy = 'cancel';
		try {
			await this.#deps.reauth(() => this.#deps.cancel(address));
			if (this.#changed(sentBy, mark)) return false;
			this.pending = null;
			this.notice = session.passwordless
				? "Change cancelled. Your account's address is the same."
				: 'Change cancelled. You still sign in with the same address.';
			return true;
		} catch (cause) {
			if (this.#changed(sentBy, mark) || cause instanceof ReauthCancelled) return false;
			this.#explain(cause, false, mark);
			return false;
		} finally {
			this.busy = null;
		}
	}
}
