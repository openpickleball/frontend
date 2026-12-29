/**
 * The session: who is signed in, if anyone. One store for the whole app, filled once
 * from `GET auth/session` (see `bootstrap()` in services.ts) and kept current by the
 * auth services.
 */
import type { OpenComponents } from '#lib/api/index.js';

/**
 * - `unknown`: the session has not been read yet. Only before the first load.
 * - `signed_out`: nobody is signed in.
 * - `pending_verification`: a sign-up or login is waiting for the player to open the
 *   link we emailed. They are not signed in yet.
 * - `pending_mfa`: a login passed the password and waits for a two-factor code. The player is
 *   not signed in yet: guarded pages send them to sign in, which shows the code step.
 * - `signed_in`: signed in, and `email` is the account's address.
 */
export type SessionStatus =
	'unknown' | 'signed_out' | 'pending_verification' | 'pending_mfa' | 'signed_in';

/** What the two-factor step accepts: a code from the app, a recovery code, or a passkey. */
export type MfaType = 'totp' | 'recovery_codes' | 'webauthn';

/** A provider the player can sign in with, as the backend names it. */
export type Provider = { id: string; name: string };

/**
 * What the backend says the session is. `email` is only known when it is signed in. `passwordless`
 * is there when the account has no password, and `providerSignup` when a sign-up with that provider
 * waits to be finished. Nobody is signed in then. It can be there beside an email or a code that waited
 * already: the sign-in page follows those, and the page a provider sends the player back to follows it.
 */
export type SessionState =
	| { status: 'signed_out'; providerSignup?: Provider }
	| { status: 'pending_verification'; providerSignup?: Provider }
	| { status: 'pending_mfa'; types: MfaType[]; providerSignup?: Provider }
	| { status: 'signed_in'; email: string; passwordless?: true };

/**
 * How sure this device is that the player's account was deleted here: `deleted` after the
 * backend's 204, `maybe` when the answer was unclear (none, a 5xx, or a 401 after such a try)
 * and the session had ended.
 */
export type AccountDeleted = 'deleted' | 'maybe';

/**
 * Who was signed in here when a request was sent, from `session.mark()`. Pass it back to
 * `session.isCurrent()` or `session.expire()` with the answer, so a late
 * answer can't end or change the session of whoever is signed in now.
 */
export type AccountMark = { readonly turn: number };

type MembershipOut = OpenComponents['schemas']['OrganizerMembershipOut'];

/**
 * One of the signed-in account's own organizer memberships. `listed`: an admin put the organizer on
 * the public list on openpb.org, which shows it only while it is verified. The backend always sends
 * it. Optional, so a made-up membership that has nothing to do with the list can leave it out.
 */
export type OrganizerMembership = Omit<MembershipOut, 'listed'> &
	Partial<Pick<MembershipOut, 'listed'>>;

type ClubOut = OpenComponents['schemas']['ClubOut'];

/**
 * A club the signed-in account is an admin of, as `list_my_clubs` gives it. The backend always sends
 * `picture` and `taken_down`. Optional, so a made-up club that needs neither can leave them out.
 */
export type ClubProfile = Omit<ClubOut, 'picture' | 'taken_down'> &
	Partial<Pick<ClubOut, 'picture' | 'taken_down'>>;

const looseCode = (code: string): string => code.toUpperCase().replaceAll('-', '');

class Session {
	status = $state<SessionStatus>('unknown');
	/**
	 * Signed in: the account's address. Pending verification: the address the player
	 * just typed, when this page knows it (a page reload forgets it). Otherwise null.
	 */
	email = $state<string | null>(null);
	/**
	 * Signed in: the account is known to have no password, because it signs in with a provider only.
	 * Without two-factor it has no way to confirm that it is them. False while unknown.
	 */
	passwordless = $state(false);
	/** Not signed in: the provider whose sign-up waits to be finished, or null. */
	providerSignup = $state<Provider | null>(null);
	/** True when the session ended while the app was open, so sign-in can say why it is back. */
	expired = $state(false);
	/**
	 * Set when the player deleted their account here, so sign-in can say it was deleted (or may
	 * have been). Null otherwise.
	 */
	accountDeleted = $state<AccountDeleted | null>(null);
	/**
	 * True after a sign out here that the backend did not confirm: this device forgot the account, but
	 * the session may still be there. The guard then keeps every page at the sign-out page. Memory
	 * only, so a reload forgets it and asks the backend again.
	 */
	signOutUnconfirmed = $state(false);
	/**
	 * While `signOutUnconfirmed`: the invite or authorize address that the next sign in
	 * goes on to. The guard sets it, so leaving the sign-out page doesn't lose it. Memory only.
	 */
	signOutNext: string | null = null;
	/**
	 * True while a sign out is under way here: until it ends, the player still looks signed in. Start
	 * no background read and keep nothing on this device then. A refused call doesn't end the session.
	 */
	signingOut = $state(false);
	/**
	 * True while the backend has not answered a request to delete the account. Sign out is held then,
	 * and deleting is held while `signingOut`, so neither answer can undo the other.
	 */
	deleting = $state(false);
	/**
	 * True after a sign out here that the backend confirmed, until a player signs in. A player's or
	 * a club's link then opens Sign in, not the welcome (frontend#897, frontend#993). It says
	 * nothing on the page. Memory only, so a reload forgets it.
	 */
	signedOutHere = $state(false);
	/** Counts where sign outs here began and ended, so a slow session read can tell it is old. */
	signOutRevision = 0;
	/** True when a login's two-factor step ran out, so sign-in can say why the password is back. */
	mfaTimedOut = $state(false);
	/** With `pending_mfa`: what the backend accepts. Empty otherwise. */
	mfaTypes = $state<MfaType[]>([]);
	/**
	 * Signed in: the account's organizer memberships, or null while unknown or loading. Display
	 * only: the backend decides what an organizer may do.
	 */
	organizers = $state<OrganizerMembership[] | null>(null);
	/**
	 * True when the last read of the memberships failed. `organizers` is then `[]`, so the account
	 * counts as a non-member, but a page that needs the memberships reads them again.
	 */
	organizersFailed = $state(false);
	/**
	 * True when the agreements hold (backend ADR 0082) refused the last read of the memberships.
	 * The list stays as it was, unknown (`null`) if it was never read.
	 */
	organizersHeld = $state(false);
	/**
	 * Signed in: the clubs the account is an admin of, or null while unknown or loading. Display only,
	 * as `organizers` is. The two lists are read and changed apart: one never says a thing of the other.
	 */
	clubs = $state<ClubProfile[] | null>(null);
	/**
	 * True when the last read of the clubs failed. `clubs` keeps the clubs it had, and an empty list
	 * becomes null. So null means unknown, and an empty list always means no clubs.
	 */
	clubsFailed = $state(false);
	/** As `organizersHeld`, for `clubs`. */
	clubsHeld = $state(false);
	/** Signed in: how many passkeys the account has, or null while unknown. */
	passkeys = $state<number | null>(null);
	/** Signed in: whether the account has an authenticator app (TOTP), or null while unknown. */
	totp = $state<boolean | null>(null);
	/**
	 * True after a sign-in in this tab, until the player answers it or leaves: the app may offer to
	 * add a passkey. Memory only, so a reload or a new tab forgets it.
	 */
	passkeyOffer = $state(false);
	#mfaEnrolled = $state<boolean | null>(null);
	/** Counts the writes to `mfaEnrolled`, so a slow read can tell it was set after it started. */
	mfaRevision = 0;

	/** Signed in: whether two-factor is on (TOTP or a passkey, backend ADR 0056), or null while unknown. */
	get mfaEnrolled(): boolean | null {
		return this.#mfaEnrolled;
	}

	set mfaEnrolled(value: boolean | null) {
		this.#mfaEnrolled = value;
		this.mfaRevision++;
	}

	get isSignedIn(): boolean {
		return this.status === 'signed_in';
	}

	/** A member of at least one organizer. False while unknown, loading or after a failure. */
	get isOrganizer(): boolean {
		return (this.organizers?.length ?? 0) > 0;
	}

	/** An admin of at least one club. False while unknown, loading or after a failure. */
	get isClubAdmin(): boolean {
		return (this.clubs?.length ?? 0) > 0;
	}

	/** Has the Organize page: an organizer member, a club admin, or both. Display only. */
	get canOrganize(): boolean {
		return this.isOrganizer || this.isClubAdmin;
	}

	/**
	 * Is the account a member of this organizer? Codes compare in any case, with or without
	 * hyphens, as the backend reads them. False while unknown. Display only.
	 */
	isMemberOf(code: string): boolean {
		const wanted = looseCode(code);
		return this.organizers?.some((m) => looseCode(m.organizer) === wanted) ?? false;
	}

	/** The account's club with this code, compared as `isMemberOf` does. Null for any other. */
	clubFor(code: string): ClubProfile | null {
		const wanted = looseCode(code);
		return this.clubs?.find((c) => looseCode(c.club) === wanted) ?? null;
	}

	/** Is the account an admin of this club? False while unknown. Display only. */
	isAdminOfClub(code: string): boolean {
		return this.clubFor(code) !== null;
	}

	/**
	 * A sign out is under way or not confirmed: only its own answer says who is signed in. Don't
	 * read the player's data then, and don't end the session for another reason.
	 */
	get signOutPending(): boolean {
		return this.signingOut || this.signOutUnconfirmed;
	}

	#leaveListeners = new Set<() => void>();

	/**
	 * Goes up each time the account signed in here changes: it leaves (a sign out, an expiry or a
	 * deletion), or one signs in, also when it is the same player again.
	 */
	#turn = 0;

	/** The address of the last account signed in here, even after it left. Null before any. */
	#lastAccount: string | null = null;

	/**
	 * Mark who is signed in here now, or that nobody is. Take it when a request is sent, and hand it
	 * back with the answer: `isCurrent` then says whether the answer still belongs here.
	 */
	mark(): AccountMark {
		return { turn: this.#turn };
	}

	/** Has the account here stayed the same since `mark` was taken? False after any change. */
	isCurrent(mark: AccountMark): boolean {
		return mark.turn === this.#turn;
	}

	/** Is `email` the last account signed in here, though it may have left since? */
	wasLastSignedIn(email: string | null): boolean {
		return email !== null && this.#lastAccount === email;
	}

	/**
	 * Run `listener` whenever this account stops being signed in here (a sign out, an expiry, or
	 * another account). Returns a function that removes it.
	 */
	onLeaveSignedIn(listener: () => void): () => void {
		this.#leaveListeners.add(listener);
		return () => void this.#leaveListeners.delete(listener);
	}

	/**
	 * Take the backend's answer. `typedEmail` is kept while verification is pending. Without one, the
	 * address of an account that was signed in here is forgotten: the pending one may be another
	 * account's, from another tab (frontend#277). Null forgets the address this page knew.
	 */
	apply(state: SessionState, typedEmail?: string | null): void {
		const left =
			this.status === 'signed_in' && !(state.status === 'signed_in' && this.email === state.email);
		const sameAccount =
			this.status === 'signed_in' && state.status === 'signed_in' && this.email === state.email;
		const entered = state.status === 'signed_in' && !sameAccount;
		if (left || entered) this.#turn++;
		if (state.status === 'signed_in') {
			this.#lastAccount = state.email;
			this.signedOutHere = false;
		}
		this.status = state.status;
		this.expired = false;
		this.accountDeleted = null;
		this.signOutUnconfirmed = false;
		this.signOutNext = null;
		this.mfaTimedOut = false;
		this.mfaTypes = state.status === 'pending_mfa' ? state.types : [];
		this.passwordless = state.status === 'signed_in' && state.passwordless === true;
		this.providerSignup = (state.status !== 'signed_in' && state.providerSignup) || null;
		if (!sameAccount) {
			this.organizers = null;
			this.organizersFailed = false;
			this.organizersHeld = false;
			this.clubs = null;
			this.clubsFailed = false;
			this.clubsHeld = false;
			this.mfaEnrolled = null;
			this.passkeys = null;
			this.totp = null;
			this.passkeyOffer = false;
		}
		if (state.status === 'signed_in') this.email = state.email;
		else if (state.status === 'pending_verification')
			this.email = typedEmail !== undefined ? typedEmail : left ? null : this.email;
		else this.email = null;
		if (left) for (const listener of this.#leaveListeners) listener();
	}

	/**
	 * The backend refused a call because the session ended. This device is signed out now, and this
	 * returns true. `sent` is the `mark()` taken when the call was sent: when the account here changed
	 * since, the answer was for another session and this changes nothing. It changes nothing during a
	 * sign out either, or after one that is not confirmed: only a sign out's own answer ends those.
	 */
	expire(sent: AccountMark): boolean {
		if (this.signOutPending || !this.isCurrent(sent)) return false;
		this.apply({ status: 'signed_out' });
		this.expired = true;
		return true;
	}

	/**
	 * The backend deleted the account and ended its sessions (`deleted`), or may have (`maybe`).
	 * This device is signed out now.
	 */
	markDeleted(state: AccountDeleted = 'deleted'): void {
		this.apply({ status: 'signed_out' });
		this.accountDeleted = state;
	}

	/** A sign out began here. End it with `endSignOut()`, after the session changed. */
	beginSignOut(): void {
		this.signingOut = true;
		this.signOutRevision++;
	}

	endSignOut(): void {
		this.signingOut = false;
		this.signOutRevision++;
	}

	/** The player signed out here, and the backend confirmed it. */
	markSignedOut(): void {
		this.apply({ status: 'signed_out' });
		this.signedOutHere = true;
	}

	/**
	 * The player signed out here, and the backend did not confirm it. This device forgets the account,
	 * and `signOutUnconfirmed` stays until the backend says what the session is.
	 */
	markSignOutUnconfirmed(): void {
		// Another lost try is still the same sign out.
		const next = this.signOutNext;
		this.apply({ status: 'signed_out' });
		this.signOutUnconfirmed = true;
		this.signOutNext = next;
	}

	/** Forget a pending verification on this device, such as "Use a different email". */
	clearPending(): void {
		if (this.status === 'pending_verification') this.apply({ status: 'signed_out' });
	}

	/** Back to the start. For tests. */
	reset(): void {
		this.#turn++;
		this.#lastAccount = null;
		this.signingOut = false;
		this.signedOutHere = false;
		this.deleting = false;
		this.status = 'unknown';
		this.email = null;
		this.expired = false;
		this.accountDeleted = null;
		this.signOutUnconfirmed = false;
		this.signOutNext = null;
		this.mfaTimedOut = false;
		this.mfaTypes = [];
		this.passwordless = false;
		this.providerSignup = null;
		this.organizers = null;
		this.organizersFailed = false;
		this.organizersHeld = false;
		this.clubs = null;
		this.clubsFailed = false;
		this.clubsHeld = false;
		this.mfaEnrolled = null;
		this.passkeys = null;
		this.totp = null;
		this.passkeyOffer = false;
	}
}

export const session = new Session();
