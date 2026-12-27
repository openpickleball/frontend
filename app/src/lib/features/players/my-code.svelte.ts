import {
	AGREEMENTS_REQUIRED,
	MFA_REQUIRED,
	isAppError,
	toAppError,
	type AppErrorKind
} from '#lib/api/index.js';
import type { PlayerCode } from '#lib/domain/index.js';
import {
	createMyPlayer,
	fetchMyPlayer,
	fetchMySignupDetails,
	type CreateMyPlayerResult,
	type PlayerCreateIn
} from './services.js';
import type { DivisionFormat, MyPlayer, Picture, SignupDetails } from './types.js';

/**
 * - `idle`: `load()` has not run.
 * - `loading`: asking the backend.
 * - `ready`: `code` is set.
 * - `confirm-details`: the account has no player, and the backend kept the details it was given
 *   at sign-up (`signupDetails`) because the password changed before the email was verified.
 *   Show them for the player to confirm (`confirmDetails()`) or change (`changeDetails()`).
 * - `needs-details`: the account has no player, and the backend needs the details (birth month
 *   and year, gender, first and last name). Show the details form, filled in with
 *   `signupDetails` after `changeDetails()`, empty otherwise.
 * - `refused`: the backend refused the age. It holds for the session: show no form and no prompt.
 * - `unverified`: the account's email is not verified yet (a 403).
 * - `mfa-required`: the API refused with 403 `mfa_required`: the account needs two-factor, or this
 *   session has not passed it. Show that, not an error: the code prompt when two-factor is on,
 *   and a link to the two-factor settings otherwise (off, or not known).
 * - `agreements-required`: the API refused with 403 `agreements_required`: the player must accept
 *   new versions of the Terms of Service or Privacy Policy first (backend ADR 0082). The notice
 *   above the page asks for that, and the root layout loads the code again after the accept.
 * - `signed-out`: nobody is signed in.
 * - `error`: the backend failed or could not be reached (`errorKind` says which). Show Try again.
 */
export type MyCodeStatus =
	| 'idle'
	| 'loading'
	| 'ready'
	| 'confirm-details'
	| 'needs-details'
	| 'refused'
	| 'unverified'
	| 'mfa-required'
	| 'agreements-required'
	| 'signed-out'
	| 'error';

export type MyCodeDeps = {
	/**
	 * `'none'` for no player yet. Throws an `AppError` otherwise. It may join a read that is out,
	 * unless `fresh`.
	 */
	fetchMyPlayer: (options?: { fresh?: boolean }) => Promise<MyPlayer | 'none'>;
	/** `'none'` when no details wait from sign-up. Throws an `AppError` otherwise. */
	fetchMySignupDetails: () => Promise<SignupDetails | 'none'>;
	/** `POST me/player`. Throws an `AppError` for a 401, 403, 404, 405, 5xx or no answer. */
	createMyPlayer: (body: PlayerCreateIn) => Promise<CreateMyPlayerResult>;
};

/** The fields of the details form. A 422 on any other field is shown as `detailProblem`. */
export const DETAIL_FIELDS = [
	'birth_month',
	'birth_year',
	'gender_division',
	'first_name',
	'last_name',
	'estimated_rating'
];

const SUBMIT_FAILED = 'Something went wrong on our side. Wait a moment, then try again.';
const DETAILS_CHANGED = 'Your details changed. Check them again before you confirm.';

/** Whether two reads of the waiting details are the same details. */
function sameDetails(a: SignupDetails, b: SignupDetails): boolean {
	return (
		a.firstName === b.firstName &&
		a.lastName === b.lastName &&
		a.birthYear === b.birthYear &&
		a.birthMonth === b.birthMonth &&
		a.genderDivision === b.genderDivision &&
		a.city === b.city &&
		a.region === b.region &&
		a.estimatedRating === b.estimatedRating
	);
}

/**
 * The signed-in player's own OPEN code, from the backend (backend#124).
 *
 * `load()` asks `GET me/player`. An account with a player gets its code from the server. The
 * backend usually creates the player when the email is verified (ADR 0094). For an account with
 * none (a 404), `load()` asks `GET me/signup-details` and never creates anything itself: an
 * empty create would confirm details the player has not seen, which may be a stranger's. Waiting
 * details are `confirm-details`: `confirmDetails()` sends `POST me/player` with `{}`, and
 * `changeDetails()` opens the form. No waiting details are `needs-details`, and
 * `submitDetails()` sends the form's values, which replace any stored ones. An age refusal is
 * `refused`, and a 403 (email not verified) is `unverified`. A 200 or 201 shows the player, and a
 * 409 from an older backend means it exists already, so it is read again. At most one confirm
 * or submit is in flight at a time (`sending`). A load waits for that whole send: it keeps the
 * send's outcome after an answer about the details, and reads again after a failed send. A late
 * answer never overwrites a newer load.
 *
 * Any other failure of a load is `error`, with Try again: a 5xx or a 405. So is no answer
 * (offline) when no code is known yet. A confirm or submit that fails that way keeps its view
 * with a problem line. When a code is known from this
 * visit, a load that gets no answer keeps it and the status stays `ready` (frontend#249), so a
 * match can still be queued. A 401, 403 or any other failure clears it. Nothing is kept in the
 * browser, so a code is only shown when the backend sent it.
 *
 * It is a singleton, so call `reset()` on sign-in and sign-out: it must never hold the previous
 * account's code or details.
 */
export class MyCode {
	status = $state<MyCodeStatus>('idle');
	/** With `error`: the kind of failure, so the page blames the connection only for `network`. */
	errorKind = $state<AppErrorKind | null>(null);
	code = $state<PlayerCode | null>(null);
	displayName = $state<string | null>(null);
	/** The player's own first name, from the same read as the code. Empty when the backend has none. */
	firstName = $state('');
	/** The player's own doubles division, from the same read as the code. */
	division = $state<DivisionFormat | null>(null);
	/** Where the player plays, from the same read as the code. Empty when not set. */
	city = $state('');
	region = $state('');
	/** The player's own picture, from the same read as the code. Null when there is none. */
	picture = $state<Picture | null>(null);
	/** The player's birth year and month, from the same read. Null when the backend sent none. */
	birthYear = $state<number | null>(null);
	birthMonth = $state<number | null>(null);
	/**
	 * With `confirm-details`, and with `needs-details` after `changeDetails()`: the details kept
	 * from sign-up. Null otherwise.
	 */
	signupDetails = $state<SignupDetails | null>(null);
	/** With `needs-details`: the backend's message per form field after a submit. */
	detailErrors = $state<Record<string, string>>({});
	/** With `confirm-details` or `needs-details`: why the last send failed, when no field explains it. */
	detailProblem = $state<string | null>(null);

	/**
	 * A confirm or submit is in flight. Every view reads it: while it is true, the buttons and
	 * the form are busy, and `confirmDetails()`, `changeDetails()` and `submitDetails()` do
	 * nothing, so no call is ever handed a create with another body.
	 */
	sending = $state(false);

	#deps: MyCodeDeps;
	#run = 0;
	/** Counts sends, so a send dropped by `reset()` never clears a newer one's `sending`. */
	#send = 0;
	/**
	 * The confirm or submit in flight, as a whole. A load waits for it before it reads anything.
	 * It resolves true when a load should keep what the send showed.
	 */
	#pending: Promise<boolean> | null = null;
	/** The send in flight failed (`#failSend`), so a load waiting for it reads again. */
	#sendFailed = false;

	constructor(deps: MyCodeDeps) {
		this.#deps = deps;
	}

	/**
	 * Find the code, or the details the account needs to give. Safe to call again. During a
	 * confirm or submit it waits for that send. It keeps what the send showed when that is an
	 * answer about the details (the code, an age refusal, the empty form for a missing detail, a
	 * 422 problem line or details that changed), since a read could otherwise find no player yet
	 * and hide it. After a failed send (agreements, two-factor, signed out, unverified, or no
	 * answer from the server) it reads again, since what the load was started for, such as an
	 * accept, may have lifted it. If a reset or a newer read came meanwhile, that one decides.
	 */
	async load(): Promise<void> {
		if (this.#pending) {
			const before = this.#run;
			const shown = await this.#pending;
			// A reset, or a newer load, came meanwhile: it decides.
			if (this.#run !== before || shown) return;
		}
		await this.#read();
	}

	/** Read `GET me/player`, then the details waiting, and show what they say. */
	async #read(): Promise<void> {
		const run = ++this.#run;
		// The first read joins one that is out, such as the nav's. Any other asks again: what it was
		// started for, such as Try again or an accept, is newer than that one.
		const fresh = this.status !== 'idle';
		// A code from this visit stays on screen while it is asked for again, so the record form
		// stays usable on a weak connection.
		if (this.code === null) this.status = 'loading';
		this.detailErrors = {};
		this.detailProblem = null;

		try {
			const found = await this.#deps.fetchMyPlayer({ fresh });
			if (run !== this.#run) return;
			if (found === 'none') {
				const waiting = await this.#deps.fetchMySignupDetails();
				if (run !== this.#run) return;
				this.#clear(waiting === 'none' ? 'needs-details' : 'confirm-details');
				if (waiting !== 'none') this.signupDetails = waiting;
			} else {
				this.#ready(found);
			}
		} catch (error) {
			if (run !== this.#run) return;
			// No answer (offline, or too weak to reply) is not a sign the code is wrong, so a code
			// from this visit stays. It is only in memory, never on the device.
			if (this.code !== null && isAppError(error) && error.kind === 'network') {
				this.status = 'ready';
				return;
			}
			this.#clear(failureStatus(error));
			if (this.status === 'error') this.errorKind = toAppError(error).kind;
		}
	}

	/**
	 * Read the code without creating anything, for a page that does not ask for it (the nav bell
	 * counts what needs the player on every page). Only from `idle`, and only an account that has a
	 * player: a missing player, a refusal or no answer leaves the status as it was, so the page
	 * that does need the code goes through `load()` as usual. A `load()` that started meanwhile wins,
	 * and a `reset()` meanwhile drops the answer, which belongs to the previous account.
	 */
	async peek(): Promise<void> {
		if (this.status !== 'idle') return;
		const run = this.#run;
		try {
			const found = await this.#deps.fetchMyPlayer();
			if (run === this.#run && this.status === 'idle' && typeof found === 'object')
				this.#ready(found);
		} catch {
			// Not an error for the caller: `load()` reports it where the code is shown.
		}
	}

	/**
	 * Send the details the backend asked for (`needs-details`). Field errors from a 422 land in
	 * `detailErrors`, anything else that keeps the form open in `detailProblem`.
	 */
	async submitDetails(body: PlayerCreateIn): Promise<void> {
		if (this.status !== 'needs-details' || this.sending) return;
		await this.#track(this.#submit(body));
	}

	async #submit(body: PlayerCreateIn): Promise<void> {
		const run = this.#run;
		const send = this.#startSend();
		this.detailErrors = {};
		this.detailProblem = null;
		try {
			const result = await this.#deps.createMyPlayer(body);
			if (run !== this.#run) return;
			// On a submit, any 422 shows its messages on the form.
			if (result.kind === 'needs-details' || result.kind === 'invalid') {
				const errors: Record<string, string> = {};
				const others: string[] = [];
				for (const [field, message] of Object.entries(result.fields)) {
					if (DETAIL_FIELDS.includes(field)) errors[field] = message;
					else others.push(message);
				}
				this.detailErrors = errors;
				this.detailProblem = others.length > 0 ? others.join(' ') : null;
				return;
			}
			await this.#settle(run, result);
		} catch (error) {
			if (run !== this.#run) return;
			this.#failSend(error);
		} finally {
			this.#endSend(send);
		}
	}

	/**
	 * Confirm the details shown with `confirm-details`: `POST me/player` with `{}`. It reads
	 * `GET me/signup-details` again first and sends only when the answer is the details on
	 * screen: another tab may have signed in another account meanwhile, and `{}` would confirm
	 * that account's details, which nobody saw. Other details are shown to check instead, with a
	 * problem line. No details end as a load would. A failed read is a failed confirm.
	 *
	 * A 422 for a missing detail means they went meanwhile (30 days after sign-up), so the empty
	 * form opens. Any other 422, and a failure to reach the server, keep the details on screen
	 * with `detailProblem`.
	 */
	async confirmDetails(): Promise<void> {
		if (this.status !== 'confirm-details' || this.sending) return;
		await this.#track(this.#confirm());
	}

	async #confirm(): Promise<void> {
		const run = this.#run;
		const send = this.#startSend();
		const shown = this.signupDetails;
		this.detailProblem = null;
		try {
			let again: SignupDetails | 'none';
			try {
				again = await this.#deps.fetchMySignupDetails();
			} catch (error) {
				// Offline or a 5xx keeps the details on screen with a problem line.
				if (run === this.#run) this.#failSend(error);
				return;
			}
			if (run !== this.#run) return;
			if (again === 'none') {
				await this.#read();
				return;
			}
			if (!shown || !sameDetails(again, shown)) {
				this.signupDetails = again;
				this.detailProblem = DETAILS_CHANGED;
				return;
			}
			const result = await this.#deps.createMyPlayer({});
			if (run !== this.#run) return;
			if (result.kind === 'needs-details') {
				this.#clear('needs-details');
				return;
			}
			if (result.kind === 'invalid') {
				const messages = Object.values(result.fields);
				this.detailProblem = messages.length > 0 ? messages.join(' ') : SUBMIT_FAILED;
				return;
			}
			await this.#settle(run, result);
		} catch (error) {
			if (run !== this.#run) return;
			this.#failSend(error);
		} finally {
			this.#endSend(send);
		}
	}

	/** Open the details form instead, filled in with the details shown (`confirm-details`). */
	changeDetails(): void {
		if (this.status !== 'confirm-details' || this.sending) return;
		this.detailErrors = {};
		this.detailProblem = null;
		this.status = 'needs-details';
	}

	/** Forget everything and drop loads and creates still in flight. */
	reset(): void {
		this.#run++;
		this.#send++;
		this.sending = false;
		this.#pending = null;
		this.signupDetails = null;
		this.detailErrors = {};
		this.detailProblem = null;
		this.code = null;
		this.displayName = null;
		this.firstName = '';
		this.division = null;
		this.city = '';
		this.region = '';
		this.picture = null;
		this.birthYear = null;
		this.birthMonth = null;
		this.errorKind = null;
		this.status = 'idle';
	}

	/**
	 * Show the name the backend returned after the player changed how it is shown. `code` is the
	 * player the answer belongs to: a late answer for another account (after a sign-out and a
	 * sign-in) changes nothing.
	 */
	showName(code: PlayerCode, displayName: string): void {
		if (this.status === 'ready' && this.code === code) this.displayName = displayName;
	}

	/**
	 * Show where the player plays after they saved it on Profile details, so Rankings offers the
	 * new place. As `showName`, an answer for another player changes nothing.
	 */
	showPlace(code: PlayerCode, city: string, region: string): void {
		if (this.status !== 'ready' || this.code !== code) return;
		this.city = city;
		this.region = region;
	}

	/**
	 * Show the picture the backend returned after the player added, changed or removed it on
	 * Profile details (null for none), so Home's header and the account tab and menu follow it.
	 * As `showName`, an answer for another player changes nothing.
	 */
	showPicture(code: PlayerCode, picture: Picture | null): void {
		if (this.status === 'ready' && this.code === code) this.picture = picture;
	}

	#startSend(): number {
		this.sending = true;
		return ++this.#send;
	}

	#endSend(send: number): void {
		if (send === this.#send) this.sending = false;
	}

	/**
	 * Run a send as the one a load waits for. A load keeps its outcome unless it failed
	 * (`#failSend`), or a reset or a read of its own (`#read`) moved the run on meanwhile. Never
	 * shared: sends refuse while one is in flight, so no call is handed a create with another body.
	 */
	async #track(work: Promise<void>): Promise<void> {
		const run = this.#run;
		this.#sendFailed = false;
		const pending = work.then(() => this.#run === run && !this.#sendFailed);
		this.#pending = pending;
		try {
			await pending;
		} finally {
			if (this.#pending === pending) this.#pending = null;
		}
	}

	/**
	 * Show a failed confirm or submit: a signed-out, two-factor, agreements or unverified answer
	 * goes to its status, and anything else stays on the view with `detailProblem`.
	 */
	#failSend(error: unknown): void {
		this.#sendFailed = true;
		const status = failureStatus(error);
		if (
			status === 'signed-out' ||
			status === 'unverified' ||
			status === 'mfa-required' ||
			status === 'agreements-required'
		) {
			this.#clear(status);
			return;
		}
		this.detailProblem = isAppError(error) ? error.message : SUBMIT_FAILED;
	}

	/**
	 * Show what a create answered, once its 422s are handled. Throws what a second
	 * `GET me/player` throws.
	 */
	async #settle(
		run: number,
		result: Exclude<CreateMyPlayerResult, { kind: 'needs-details' | 'invalid' }>
	): Promise<void> {
		switch (result.kind) {
			case 'created':
				this.#ready(result.player);
				return;
			case 'conflict': {
				// Another tab or request made the player: read it.
				const again = await this.#deps.fetchMyPlayer();
				if (run !== this.#run) return;
				if (typeof again === 'object') this.#ready(again);
				else this.#clear('error');
				return;
			}
			case 'refused':
				this.#clear('refused');
				return;
		}
	}

	#ready(player: MyPlayer): void {
		this.signupDetails = null;
		this.code = player.code;
		this.displayName = player.displayName;
		this.firstName = player.firstName;
		this.division = player.division;
		this.city = player.city;
		this.region = player.region;
		this.picture = player.picture;
		this.birthYear = player.birthYear ?? null;
		this.birthMonth = player.birthMonth ?? null;
		this.status = 'ready';
	}

	#clear(status: MyCodeStatus): void {
		this.signupDetails = null;
		this.code = null;
		this.displayName = null;
		this.firstName = '';
		this.division = null;
		this.city = '';
		this.region = '';
		this.picture = null;
		this.birthYear = null;
		this.birthMonth = null;
		this.errorKind = null;
		this.status = status;
	}
}

/** The status a failure ends in. No answer (offline) is an error too: Try again asks again. */
function failureStatus(error: unknown): MyCodeStatus {
	if (!isAppError(error)) return 'error';
	if (error.kind === 'unauthenticated') return 'signed-out';
	// A 403 `mfa_required` is about two-factor, not the email.
	if (error.code === MFA_REQUIRED) return 'mfa-required';
	// So is a 403 `agreements_required`: the account is held until the player accepts the update.
	if (error.code === AGREEMENTS_REQUIRED) return 'agreements-required';
	if (error.kind === 'forbidden') return 'unverified';
	return 'error';
}

export function createMyCode(deps: Partial<MyCodeDeps> = {}): MyCode {
	return new MyCode({
		fetchMyPlayer: deps.fetchMyPlayer ?? ((options) => fetchMyPlayer(options)),
		fetchMySignupDetails: deps.fetchMySignupDetails ?? (() => fetchMySignupDetails()),
		createMyPlayer: deps.createMyPlayer ?? ((body) => createMyPlayer(body))
	});
}

/** The app-wide store. */
export const myCode = createMyCode();
