/**
 * The agreements hold (backend ADR 0082). When the Terms of Service or the Privacy Policy gets a
 * new version, the API answers 403 `agreements_required` to almost every call until the player
 * accepts it. `watchAgreementsRequired` hears every such refusal, reads which agreements changed
 * once, and `AgreementsNotice` asks the player to accept them. Nothing is kept in the browser.
 */
import {
	AGREEMENTS_REQUIRED,
	api as appApi,
	isAppError,
	toAppError,
	unwrap,
	type ApiOption,
	type AppErrorKind,
	type OpenComponents
} from '#lib/api/index.js';
import { session } from './session.svelte.js';

/** An agreement a player accepts, as the API names it. */
export type AgreementName = OpenComponents['schemas']['Agreement'];

type AgreementStatusOut = OpenComponents['schemas']['AgreementStatusOut'];

/**
 * - `clear`: nothing to accept, or nothing known yet. No notice.
 * - `loading`: a refusal came, and the list of changed agreements is being read.
 * - `held`: `pending` lists what the player must accept. Show the notice.
 * - `error`: the list could not be read. `failure` says why, and `retry()` reads it again.
 */
export type AgreementsStatus = 'clear' | 'loading' | 'held' | 'error';

/** Each agreement's field in `accept_agreements` and the backend's message for it. */
const FIELDS: Record<
	AgreementName,
	{ field: 'accepted_terms' | 'accepted_privacy'; message: string }
> = {
	terms_of_service: { field: 'accepted_terms', message: 'Accept the Terms of Service.' },
	privacy_policy: { field: 'accepted_privacy', message: 'Accept the Privacy Policy.' }
};

/** Terms first, as the API lists them. */
const ORDER: readonly AgreementName[] = ['terms_of_service', 'privacy_policy'];

/** A pending agreement this app does not know, so it can't show a box for it. */
function unknownPending(list: AgreementStatusOut[]): boolean {
	return list.some((a) => a.pending && !ORDER.includes(a.agreement));
}

/** When the API keeps refusing, but its list gives nothing the player can accept. */
const STUCK =
	"We couldn't finish the update. Wait a moment, then try again. You can still sign out.";

/** When an accept was refused and the list it was for has not changed. */
const ACCEPT_FAILED = "We couldn't accept the update. Wait a moment, then try again.";

/** True when a refusal names an agreement field, any of them, so the list may be out of date. */
function namesOtherAgreement(fields: Record<string, string[]>): boolean {
	const known: string[] = Object.values(FIELDS).map((f) => f.field);
	return Object.keys(fields).some((key) => known.includes(key) || key.startsWith('accepted_'));
}

function pendingOf(list: AgreementStatusOut[]): AgreementName[] {
	return ORDER.filter((name) => list.some((a) => a.agreement === name && a.pending));
}

/** The hold's state. One app-wide instance, `agreements`. Tests make their own. */
export class AgreementsStore {
	status = $state<AgreementsStatus>('clear');
	/** With `held`: the agreements to accept, Terms first. */
	pending = $state<AgreementName[]>([]);
	/** The message on each box, from an unticked box or a 422. */
	fieldErrors = $state<Partial<Record<AgreementName, string>>>({});
	/**
	 * The boxes the player ticked, for the list on screen. Cleared when a hold starts, when the
	 * list changes and on reset, so a box is never ticked for the player. Kept through a failed
	 * accept of the same list.
	 */
	ticked = $state<Partial<Record<AgreementName, boolean>>>({});
	/**
	 * True when an accept found the list out of date (another agreement became pending meanwhile)
	 * and the notice now shows the new one. Cleared by the next accept, a new hold and reset.
	 */
	listChanged = $state(false);
	/**
	 * Moves on when a hold that refused a read ends, so the layout mounts the page again and a
	 * screen that loads its own data loads it again. A hold that refused only changes leaves it,
	 * so what the player typed stays.
	 */
	revision = $state(0);
	/** Counts the accepts that ended a hold, so the notice can move focus and say it worked. */
	accepted = $state(0);
	/** The hold refused a read (GET or HEAD). */
	#blockedRead = false;
	/** True while an accept is being sent. */
	submitting = $state(false);
	/** Why the last read or accept failed, when no field explains it. */
	failure = $state<string | null>(null);

	/** The account the hold belongs to. An answer for any other is dropped. */
	#account: string | null = null;
	/** Tells one hold from the next, so a late answer can't change a newer one. */
	#run = 0;
	#reading: Promise<void> | null = null;
	/**
	 * The account whose hold ended last, until it is held again with a list to show. A refusal
	 * after that, with a list that again shows nothing to accept, is an error, never another rerun.
	 */
	#clearedFor: string | null = null;
	#api = appApi;
	#onAccepted: () => void = () => {};
	/** Paths of reads the caller runs again itself after an accept: they never move `revision`. */
	#background: readonly string[] = [];

	/** Set by `watchAgreementsRequired`. */
	configure(api: typeof appApi, onAccepted: () => void, background: readonly string[] = []): void {
		this.#api = api;
		this.#onAccepted = onAccepted;
		this.#background = background;
	}

	/** A refusal for `email`. Reads the list unless it is known or being read. */
	refused(email: string, method = 'GET', path = '', query = ''): Promise<void> {
		if (this.#account !== null && this.#account !== email) this.reset();
		const read = method === 'GET' || method === 'HEAD';
		const background = this.#background.some((entry) => isBackground(entry, path, query));
		if (read && !background) this.#blockedRead = true;
		if (this.status === 'held') return Promise.resolve();
		if (this.#reading) return this.#reading;
		return this.#read(email);
	}

	/** Read the list again after it failed. */
	retry(): Promise<void> {
		const email = this.#account;
		if (this.status !== 'error' || !email || !this.#current(email)) return Promise.resolve();
		return this.#read(email);
	}

	/**
	 * Accept the pending agreements. `ticked` says which boxes are ticked. An unticked pending one
	 * gets its message and nothing is sent. A 422 lands on its fields. Any other failure keeps the
	 * notice with `failure` set, so the player can try again.
	 */
	async accept(ticked: Partial<Record<AgreementName, boolean>> = this.ticked): Promise<void> {
		if (this.status !== 'held' || this.submitting) return;
		const errors: Partial<Record<AgreementName, string>> = {};
		for (const name of this.pending) {
			if (ticked[name] !== true) errors[name] = FIELDS[name].message;
		}
		this.fieldErrors = errors;
		this.failure = null;
		this.listChanged = false;
		const email = this.#account;
		if (Object.keys(errors).length > 0 || !email) return;

		const body: Partial<Record<'accepted_terms' | 'accepted_privacy', boolean>> = {};
		for (const name of this.pending) body[FIELDS[name].field] = true;
		const run = this.#run;
		this.submitting = true;
		try {
			const answer = await unwrap(this.#api.open.POST('/api/v1/accounts/me/agreements', { body }));
			if (run !== this.#run || !this.#current(email)) return;
			this.#apply(email, answer.agreements);
			// The await above may have changed the status: TypeScript still narrows it to 'held'.
			if ((this.status as AgreementsStatus) === 'clear') this.accepted++;
		} catch (error) {
			if (run !== this.#run || !this.#current(email)) return;
			const appError = isAppError(error) ? error : toAppError(error);
			const onFields: Partial<Record<AgreementName, string>> = {};
			for (const name of this.pending) {
				const message = appError.fields[FIELDS[name].field]?.[0];
				if (message) onFields[name] = message;
			}
			if (appError.kind === 'validation' && Object.keys(onFields).length > 0) {
				this.fieldErrors = onFields;
			} else if (appError.kind === 'validation' && namesOtherAgreement(appError.fields)) {
				// Another agreement became pending since the list was read: show the new list.
				await this.#reread(email, run);
			} else {
				this.failure = appError.message;
			}
		} finally {
			if (run === this.#run) this.submitting = false;
		}
	}

	/** Forget the hold: on sign-out and on an account change. Answers still on the way are dropped. */
	reset(): void {
		this.#run++;
		this.#account = null;
		this.#reading = null;
		this.#clearedFor = null;
		this.ticked = {};
		this.listChanged = false;
		this.#blockedRead = false;
		this.status = 'clear';
		this.pending = [];
		this.fieldErrors = {};
		this.submitting = false;
		this.failure = null;
	}

	#current(email: string): boolean {
		return this.#account === email && session.isSignedIn && session.email === email;
	}

	/**
	 * Reads the list again during an accept, keeping the notice on screen. A list with nothing
	 * pending (another tab accepted) ends the hold as an accept does. A new list says it changed.
	 * The same list again means the refusal was about something else: a plain failure, once.
	 */
	async #reread(email: string, run: number): Promise<void> {
		const before = this.pending.join();
		try {
			const answer = await unwrap(this.#api.open.GET('/api/v1/accounts/me/agreements'));
			if (run !== this.#run || !this.#current(email)) return;
			this.#apply(email, answer.agreements);
			const status = this.status as AgreementsStatus;
			if (status === 'clear') this.accepted++;
			else if (status === 'held' && this.pending.join() !== before) this.listChanged = true;
			else if (status === 'held') this.failure = ACCEPT_FAILED;
		} catch (error) {
			if (run !== this.#run || !this.#current(email)) return;
			this.failure = (isAppError(error) ? error : toAppError(error)).message;
		}
	}

	#read(email: string): Promise<void> {
		const run = this.#run;
		this.#account = email;
		this.status = 'loading';
		this.failure = null;
		const reading = (async () => {
			try {
				const answer = await unwrap(this.#api.open.GET('/api/v1/accounts/me/agreements'));
				if (run !== this.#run || !this.#current(email)) return;
				this.#apply(email, answer.agreements);
			} catch (error) {
				if (run !== this.#run || !this.#current(email)) return;
				this.status = 'error';
				this.failure = (isAppError(error) ? error : toAppError(error)).message;
			} finally {
				if (run === this.#run) this.#reading = null;
			}
		})();
		this.#reading = reading;
		return reading;
	}

	/** Show what the API listed. Nothing pending ends the hold and runs what it blocked again. */
	#apply(email: string, list: AgreementStatusOut[]): void {
		const pending = pendingOf(list);
		this.fieldErrors = {};
		this.failure = null;
		// Nothing the player can accept would end this hold: say so, with Try again.
		const stuck = unknownPending(list) || (pending.length === 0 && this.#clearedFor === email);
		if (stuck) {
			this.status = 'error';
			this.pending = [];
			this.failure = STUCK;
			return;
		}
		if (pending.length === 0) {
			this.status = 'clear';
			this.pending = [];
			this.ticked = {};
			this.#account = null;
			this.#clearedFor = email;
			if (this.#blockedRead) this.revision++;
			this.#blockedRead = false;
			this.#onAccepted();
			return;
		}
		this.#clearedFor = null;
		// A new hold, or a list that changed, starts with every box unticked.
		if (this.status !== 'held' || pending.join() !== this.pending.join()) this.ticked = {};
		// A version can move while the player accepts: show the new list, never resend by itself.
		this.pending = pending;
		this.status = 'held';
	}
}

/**
 * Whether a refused read is the background read `entry` names. An entry is a path, such as
 * `/api/v1/me/notifications`, which matches any query, or a path and a query, such as
 * `/api/v1/me/matches?show=needs-you`, which matches only when each of its parameters has exactly
 * those values. Other parameters, such as paging, may differ.
 */
function isBackground(entry: string, path: string, query: string): boolean {
	const [entryPath, entryQuery = ''] = entry.split('?');
	if (entryPath !== path) return false;
	const wanted = new URLSearchParams(entryQuery);
	const got = new URLSearchParams(query);
	return [...new Set(wanted.keys())].every(
		(key) => got.getAll(key).join('&') === wanted.getAll(key).join('&')
	);
}

/** The app-wide store. `AgreementsNotice` shows it. */
export const agreements = new AgreementsStore();

/**
 * Notice every 403 `agreements_required` from the API, so one notice can ask the player to accept
 * the changed agreements. A refusal while nobody is signed in is ignored. `onAccepted` runs once
 * the hold is over, so the caller can run what it blocked again. `background` lists the reads
 * `onAccepted` runs again itself, each a path with an optional query (`isBackground`): any other
 * refused read is the page's own, and moves `agreements.revision`. The root layout calls it once.
 * Returns a function that stops watching.
 */
export function watchAgreementsRequired(
	onAccepted: () => void,
	{ api = appApi, background = [] }: ApiOption & { background?: readonly string[] } = {}
): () => void {
	agreements.configure(api, onAccepted, background);
	return api.onAgreementsRequired(({ method, path, query }) => {
		const email = session.isSignedIn ? session.email : null;
		if (!email) return;
		void agreements.refused(email, method, path, query);
	});
}

/**
 * Did a screen fail because of the agreements hold? Decided from the screen's own error: its
 * `code` when the screen keeps it (`agreements_required`), otherwise its `kind` (`forbidden`).
 * Only while the notice asks the player to accept (`held`): not while the hold is being read or
 * could not be read. The screen then shows `AGREEMENTS_REQUIRED_MESSAGE`, never a server or
 * connection problem.
 */
export function failedOnHold(kind: AppErrorKind | null | undefined, code?: string | null): boolean {
	if (agreements.status !== 'held') return false;
	if (code !== undefined && code !== null) return code === AGREEMENTS_REQUIRED;
	return kind === 'forbidden';
}
