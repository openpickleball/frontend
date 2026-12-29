/**
 * What the signed-in account's screens need besides the session: its organizer memberships, the clubs it is
 * an admin of, and its two-factor state.
 */
import {
	AGREEMENTS_REQUIRED,
	allauthParams,
	api as appApi,
	type Api,
	type ApiOption
} from '#lib/api/index.js';
import {
	session,
	type AccountMark,
	type ClubProfile,
	type OrganizerMembership
} from './session.svelte.js';
import { settle, type Settled } from './allauth-call.js';

/**
 * Read what the signed-in account's screens need besides the session: its organizer memberships
 * (`GET organizer/organizers`) and whether two-factor is on (`GET account/authenticators`), in
 * parallel. A failed call leaves the safe answer: no memberships, and two-factor unknown. It
 * never throws. An answer for an account that is no longer signed in is dropped. It starts a read of
 * the clubs too (`loadClubs`), and does not wait for it.
 */
export function loadAccountState(options: ApiOption = {}): Promise<void> {
	const loading = readAccountState(options);
	accountStateLoading = loading;
	void loading.finally(() => {
		if (accountStateLoading === loading) accountStateLoading = null;
	});
	return loading;
}

/** The signed-in account's two-factor methods: an authenticator app, and how many passkeys. */
export type Methods = { totp: boolean; passkeys: number };

/** `GET account/authenticators`. A lost connection is a `network` AppError. */
export function readAuthenticators(api: Api): Promise<Settled> {
	return settle(
		api.allauth.GET('/_allauth/{client}/v1/account/authenticators', { params: allauthParams })
	);
}

/** The account state's own read of the authenticators, for the page that opens with it. */
type AuthenticatorsRead = {
	api: Api;
	/** Who was signed in when it was sent, and how many sign outs had begun or ended. */
	account: AccountMark;
	signOuts: number;
	/** `session.mfaRevision` when it was sent, and then as its own answer left it. */
	revision: number;
	answer: Promise<Settled>;
};
let authenticatorsRead: AuthenticatorsRead | null = null;
/** The first page has mounted, so it took the answer or doesn't need it. */
let opened = false;

/** Send the account state's read of the authenticators, and offer it to the page that opens. */
function offerAuthenticators(api: Api): AuthenticatorsRead {
	const read: AuthenticatorsRead = {
		api,
		account: session.mark(),
		signOuts: session.signOutRevision,
		revision: session.mfaRevision,
		answer: readAuthenticators(api)
	};
	authenticatorsRead = read;
	const drop = () => {
		if (authenticatorsRead === read) authenticatorsRead = null;
	};
	// An answer can come before the first page has mounted, so it waits for that page. After that,
	// and after a failure, only a read that is still out can be joined.
	read.answer.then((result) => {
		if (opened || !result.response.ok) drop();
	}, drop);
	return read;
}

/**
 * The account state's read of the authenticators, for a page that opens and needs the same answer
 * (frontend#864). One page takes it, once. Null when there is none, when it was sent for another
 * account or before a sign out, or when two-factor changed here since.
 */
export function takeAuthenticatorsRead(api: Api): Promise<Settled> | null {
	const read = authenticatorsRead;
	authenticatorsRead = null;
	if (!read || read.api !== api || !session.isCurrent(read.account)) return null;
	if (read.signOuts !== session.signOutRevision) return null;
	return read.revision === session.mfaRevision ? read.answer : null;
}

/** The first page has mounted. The root layout calls it once: no later page gets an old answer. */
export function appOpened(): void {
	opened = true;
	const read = authenticatorsRead;
	if (!read) return;
	// Out still: a page that mounts before it answers may join it. Settled: this drops it.
	const drop = () => {
		if (authenticatorsRead === read) authenticatorsRead = null;
	};
	read.answer.then(drop, drop);
}

/**
 * The signed-in account's two-factor methods, from `GET account/authenticators`, which allauth
 * answers even to a session the OPEN API refuses with `mfa_required`. Null when unknown.
 */
async function readMethods(answer: Promise<Settled>): Promise<Methods | null> {
	try {
		const result = await answer;
		if (!result.response.ok) return null;
		const list = (result.data as { data?: { type?: unknown }[] } | undefined)?.data;
		if (!Array.isArray(list)) return null;
		return {
			totp: list.some((item) => item.type === 'totp'),
			passkeys: list.filter((item) => item.type === 'webauthn').length
		};
	} catch {
		return null;
	}
}

/**
 * Keep the session's two-factor state current: `totp`, `passkeys`, and `mfaEnrolled`, which is on
 * with an authenticator app or a passkey (backend ADR 0056).
 */
export function setMfaMethods(methods: Methods): void {
	session.totp = methods.totp;
	session.passkeys = methods.passkeys;
	session.mfaEnrolled = methods.totp || methods.passkeys > 0;
	// An account with a passkey is not offered one (review C3).
	if (methods.passkeys > 0) session.passkeyOffer = false;
}

/**
 * The signed-in account's organizer memberships, once known: it waits for any read in flight
 * (sign-in starts one without waiting), and runs one when the list is still unknown or the last
 * read failed. Empty when the read fails. Call it after the session is read.
 */
export async function settledMemberships(options: ApiOption = {}): Promise<OrganizerMembership[]> {
	// A read that failed while this call waited for it is not tried again at once, so one visit
	// makes one read. The next visit tries again.
	let waited = false;
	while (accountStateLoading) {
		waited = true;
		await accountStateLoading;
	}
	const retry = session.organizersFailed && !waited;
	if (session.isSignedIn && (session.organizers === null || retry)) await loadAccountState(options);
	return session.organizers ?? [];
}

/**
 * Read the clubs the signed-in account is an admin of (`GET clubs`). Their own read: nothing that
 * needs only the memberships waits for it. One that fails sets `session.clubsFailed` and keeps the clubs
 * the app had, but not an empty list: there may be a club by now, so that becomes null, unknown. An
 * empty list therefore always means no clubs. It gives the clubs it found, or null when it failed, was
 * held, or is out of date (a newer read, or another account). It never throws.
 */
export function loadClubs(options: ApiOption = {}): Promise<ClubProfile[] | null> {
	const loading = readClubs(options);
	clubsLoading = loading;
	void loading.finally(() => {
		if (clubsLoading === loading) clubsLoading = null;
	});
	return loading;
}

/** The clubs read in flight. */
let clubsLoading: Promise<unknown> | null = null;

/**
 * Waits for the signed-in account's clubs, as `settledMemberships` does for the memberships: for any
 * read in flight, or for a new one when they are unknown or the last read failed. They can still be
 * unknown then: `session.clubs` is null.
 */
export async function settledClubs(options: ApiOption = {}): Promise<void> {
	let waited = false;
	while (clubsLoading) {
		waited = true;
		await clubsLoading;
	}
	const wanted = session.clubsFailed ? !waited : session.clubs === null;
	if (session.isSignedIn && wanted) await loadClubs(options);
}

/** Counts the account state reads started, so only the newest one writes the organizer list. */
let accountReads = 0;
/** The same for the clubs: a change of one list must not drop a read of the other. */
let clubReads = 0;

/**
 * A membership as a change of it answered (a rename, your own role, an accepted invite), for the
 * account signed in now. It is newer than any read that is out, so those no longer write the list.
 */
export function takeMembership(membership: OrganizerMembership): void {
	accountReads++;
	const others = (session.organizers ?? []).filter((m) => m.organizer !== membership.organizer);
	session.organizers = [...others, membership].sort((a, b) => (a.organizer < b.organizer ? -1 : 1));
}

/**
 * Keeps the memberships as they are here, whatever a read that is out answers. For a removal that
 * may be your own: the page leaves first, and then reads them again (`loadAccountState`).
 */
export function dropMembershipsRead(): void {
	accountReads++;
}

/**
 * A club as a change of it answered (a new one, an edit, an accepted invite), for the account signed
 * in now. As `takeMembership`: newer than any read of the clubs that is out.
 */
export function takeClub(club: ClubProfile): void {
	clubReads++;
	const others = (session.clubs ?? []).filter((c) => c.club !== club.club);
	session.clubs = [...others, club].sort((a, b) => (a.club < b.club ? -1 : 1));
}

/**
 * Whether OPEN took a club down, as the club's own page just read it, for the account signed in now.
 * Only that: the app never changes it itself, while the name and place it read can be from before
 * an edit that landed meanwhile. A club the app doesn't have is never added, because anyone may read one.
 * A read of the clubs that is out still counts, and a failed one stays failed.
 */
export function noteTakenDown(club: string, takenDown: boolean): void {
	if (!session.clubs?.some((c) => c.club === club)) return;
	session.clubs = session.clubs.map((c) => (c.club === club ? { ...c, taken_down: takenDown } : c));
}

/** As `dropMembershipsRead`, for the clubs: before a removal that may be your own. */
export function dropClubsRead(): void {
	clubReads++;
}

/** The account state read in flight, so a notice can wait until two-factor is known. */
let accountStateLoading: Promise<void> | null = null;

/** The account state read in flight, if any (an `export let` can't be read as a function). */
export function accountStateRead(): Promise<void> | null {
	return accountStateLoading;
}

/**
 * One of the account's two lists. `held`: the agreements hold refused the read, which says nothing
 * about the list. Null: it failed.
 */
async function readList<T>(
	call: () => Promise<{ data?: T[]; error?: unknown; response: Response }>
): Promise<T[] | null | 'held'> {
	try {
		const result = await settle(call());
		const code = (result.error as { code?: unknown } | undefined)?.code;
		if (result.response.status === 403 && code === AGREEMENTS_REQUIRED) return 'held';
		return result.response.ok && Array.isArray(result.data) ? result.data : null;
	} catch {
		return null;
	}
}

async function readAccountState({ api = appApi }: ApiOption = {}): Promise<void> {
	const email = session.isSignedIn ? session.email : null;
	if (!email) return;
	const current = () => session.isSignedIn && session.email === email;
	const revision = session.mfaRevision;
	const read = ++accountReads;
	void loadClubs({ api });
	const organizers = readList<OrganizerMembership>(() =>
		api.open.GET('/api/v1/organizer/organizers')
	);
	const authenticators = offerAuthenticators(api);
	const enrolled = readMethods(authenticators.answer);
	const [memberships, mfa] = await Promise.all([organizers, enrolled]);
	if (!current()) return;
	// Only the newest read writes the list: an older one may have been refused before the session
	// passed two-factor, and would overwrite the real memberships.
	// A failed read leaves no memberships, the safe answer, and marks them to be read again.
	// A read the agreements hold refused keeps the list the app had, so a held organizer keeps
	// the organizer area. The accept reads it again.
	if (read === accountReads) session.organizersHeld = memberships === 'held';
	if (read === accountReads && memberships !== 'held') {
		session.organizers = memberships ?? [];
		session.organizersFailed = memberships === null;
	}
	// A value set while this read waited (turning TOTP on, say) is newer: keep it.
	if (session.mfaRevision !== revision) return;
	if (mfa) setMfaMethods(mfa);
	else session.mfaEnrolled = null;
	authenticators.revision = session.mfaRevision;
}

/** Only the newest read writes the clubs. One the agreements hold refused keeps them too. */
async function readClubs({ api = appApi }: ApiOption): Promise<ClubProfile[] | null> {
	const email = session.isSignedIn ? session.email : null;
	if (!email) return null;
	const read = ++clubReads;
	const clubs = await readList<ClubProfile>(() => api.open.GET('/api/v1/clubs'));
	if (!session.isSignedIn || session.email !== email || read !== clubReads) return null;
	session.clubsHeld = clubs === 'held';
	if (clubs === 'held') return null;
	session.clubsFailed = clubs === null;
	if (clubs) session.clubs = clubs;
	else if (session.clubs?.length === 0) session.clubs = null;
	return clubs;
}

/**
 * Ask allauth again whether two-factor is on for the signed-in account, and keep
 * `session.mfaEnrolled` current. Resolves to the answer, or null when it is unknown or another
 * account signed in while it asked (then nothing is written). A value set while it asked is
 * newer, so it is kept and returned.
 */
export async function checkMfaEnrolled({ api = appApi }: ApiOption = {}): Promise<boolean | null> {
	if (!session.isSignedIn) return null;
	const email = session.email;
	const revision = session.mfaRevision;
	const fresh = await readMethods(readAuthenticators(api));
	if (!session.isSignedIn || session.email !== email) return null;
	// A value set while this read waited (turning TOTP on, say) is newer: keep it.
	if (session.mfaRevision !== revision) return session.mfaEnrolled;
	if (fresh === null) return null;
	setMfaMethods(fresh);
	return session.mfaEnrolled;
}
