/**
 * Reauthentication: some calls need the player to confirm it is them first (turning two-factor
 * on or off, new recovery codes, and deleting the account). The backend says so with an
 * allauth 401 listing `reauthenticate` or `mfa_reauthenticate`, or an OPEN 403
 * `reauthentication_required`. `withReauth` catches that, opens the one prompt
 * (`ReauthPrompt`, in the root layout), and sends the call once more after the player confirms.
 */
import {
	AppError,
	REAUTH_FAILED_CODE,
	isAppError,
	noWayToConfirm,
	reauthCodeTypesOf,
	reauthFlowsOf,
	type ReauthCodeType,
	type ReauthMethod
} from '#lib/api/index.js';
import { session } from './session.svelte.js';
import { passkeysSupported } from './webauthn.js';

/** The order the prompt offers the ways to confirm: a passkey first (frontend#440). */
const METHOD_ORDER: ReauthMethod[] = ['passkey', 'password', 'code'];

/**
 * The player closed the prompt, or the account that asked is no longer signed in here. The call
 * was not sent again, so callers show no error.
 */
export class ReauthCancelled extends Error {
	constructor() {
		super('Reauthentication was cancelled.');
		this.name = 'ReauthCancelled';
	}
}

/** The prompt's state. `ReauthPrompt` shows it while `request` is set. */
class ReauthPromptStore {
	/**
	 * The open request: the ways the player may confirm, the first one shown first, and the kinds
	 * of code the code step takes.
	 */
	request = $state<{ id: number; methods: ReauthMethod[]; codeTypes: ReauthCodeType[] } | null>(
		null
	);
	/** Tells one request from the next, so a late answer can't settle a newer one. */
	#nextId = 0;
	/** What the player typed. Kept here, not in the dialog, so every close can clear it. */
	password = $state('');
	code = $state('');
	#pending: Promise<boolean> | null = null;
	#resolve: ((ok: boolean) => void) | null = null;

	/** Open the prompt, or join the one already open and add the ways this call offers. */
	open(methods: ReauthMethod[], codeTypes: ReauthCodeType[]): Promise<boolean> {
		if (this.#pending && this.request) {
			const all = new Set([...this.request.methods, ...methods]);
			const types = new Set([...this.request.codeTypes, ...codeTypes]);
			const typeOrder: ReauthCodeType[] = ['totp', 'recovery_codes'];
			const merged = {
				methods: METHOD_ORDER.filter((method) => all.has(method)),
				codeTypes: typeOrder.filter((type) => types.has(type))
			};
			const same =
				merged.methods.join() === this.request.methods.join() &&
				merged.codeTypes.join() === this.request.codeTypes.join();
			// Same id: the prompt keeps the player where they are and only offers what was added.
			if (!same) this.request = { id: this.request.id, ...merged };
			return this.#pending;
		}
		this.request = { id: ++this.#nextId, methods, codeTypes };
		this.#pending = new Promise<boolean>((resolve) => (this.#resolve = resolve));
		return this.#pending;
	}

	/** Close the prompt: true after a reauthentication, false on Cancel. */
	settle(ok: boolean): void {
		const resolve = this.#resolve;
		this.request = null;
		this.password = '';
		this.code = '';
		this.#pending = null;
		this.#resolve = null;
		resolve?.(ok);
	}
}

export const reauthPrompt = new ReauthPromptStore();

// A prompt for an account that is no longer signed in here has nothing left to confirm.
session.onLeaveSignedIn(() => {
	if (reauthPrompt.request) reauthPrompt.settle(false);
});

/**
 * Ask the player to confirm it is them. Resolves true after they did, false when they cancelled.
 * `codeTypes` are the kinds of code the code step takes (both by default, as allauth's do).
 * A code is not offered to an account known to have no two-factor, unless it is the only way or
 * `fromBackend` is set.
 * A passkey is never offered where the browser has none. Where it has, a code step also offers
 * the passkey of an account known to have one, since a passkey confirms two-factor too (backend
 * ADR 0056). With no other way left, the prompt opens with none and says this browser can't use
 * a passkey (review C5). An account known to have no app is asked for a recovery code, not an app
 * code, unless `fromBackend` is set (review C6).
 *
 * `fromBackend` says the ways and the code types came from allauth's own flows. They are the
 * account's state now, while this tab may not know that two-factor was turned on somewhere else.
 */
export function requestReauth(
	methods: ReauthMethod[],
	codeTypes: ReauthCodeType[] = ['totp', 'recovery_codes'],
	{ fromBackend = false }: { fromBackend?: boolean } = {}
): Promise<boolean> {
	const known =
		!fromBackend && session.mfaEnrolled === false
			? methods.filter((method) => method !== 'code')
			: methods;
	const supported = passkeysSupported();
	const addsPasskey = supported && known.includes('code') && (session.passkeys ?? 0) > 0;
	const offered = (method: ReauthMethod) =>
		method === 'passkey'
			? supported && (known.includes(method) || addsPasskey)
			: known.includes(method);
	const usable = METHOD_ORDER.filter(offered);
	const fallback = METHOD_ORDER.filter(
		(method) => methods.includes(method) && (method !== 'passkey' || supported)
	);
	const types =
		!fromBackend && session.totp === false
			? codeTypes.filter((type) => type !== 'totp')
			: codeTypes;
	return reauthPrompt.open(
		usable.length > 0 ? usable : fallback,
		types.length > 0 ? types : codeTypes
	);
}

/** Leaves out the password of an account known to have none, and its code with no two-factor. */
function mayHave(method: ReauthMethod): boolean {
	if (!session.passwordless) return true;
	return method !== 'password' && (method !== 'code' || session.mfaEnrolled !== false);
}

/** The ways to confirm that `confirmItsYou` asks for. `requestReauth` adds a passkey to a code. */
const waysNow = () => (['password', 'code'] as const).filter(mayHave);

/** Can the signed-in player confirm it is them? Not with no password and no two-factor. */
export const canConfirm = () => waysNow().length > 0;

/**
 * Ask the player to confirm it is them now, before a step the backend can only refuse later, such as
 * a page load. Throws `ReauthCancelled` as `withReauth` does, and `NO_WAY_TO_CONFIRM`.
 */
export async function confirmItsYou(): Promise<void> {
	const methods = waysNow();
	if (methods.length === 0) throw noWayToConfirm(403);
	const sent = session.mark();
	if (!(await requestReauth(methods)) || !session.isCurrent(sent)) throw new ReauthCancelled();
}

/**
 * Run `call`. When the backend asks for a reauthentication, ask the player, then run `call` once
 * more. A second refusal becomes an `AppError` that says the confirmation did not work. On Cancel
 * it throws `ReauthCancelled`.
 *
 * The confirmation and the second call are for the account that made the first one. When that
 * account left meanwhile, it throws `ReauthCancelled` too, and the prompt never opens for whoever
 * is there now.
 *
 * `only` narrows the ways the prompt offers to those the call accepts, when the error offers any
 * of them: a results upload by an account with two-factor takes a code, not the password.
 *
 * An account with no password and no two-factor can't confirm. It is not asked, and the error says
 * to set a password (`NO_WAY_TO_CONFIRM`).
 */
export async function withReauth<T>(
	call: () => Promise<T>,
	{ only }: { only?: readonly ReauthMethod[] } = {}
): Promise<T> {
	const sent = session.mark();
	try {
		return await call();
	} catch (error) {
		const offered = isAppError(error) ? reauthFlowsOf(error) : null;
		if (!offered) throw error;
		if (!session.isCurrent(sent)) throw new ReauthCancelled();
		const narrowed = only ? offered.filter((method) => only.includes(method)) : offered;
		// allauth's 401 lists the ways and code types the account has now; OPEN's 403 does not.
		const fromBackend = (error as AppError).status === 401;
		const ways = narrowed.length > 0 ? narrowed : offered;
		const methods = fromBackend ? ways : ways.filter(mayHave);
		if (methods.length === 0) throw noWayToConfirm((error as AppError).status ?? 403, error);
		if (!(await requestReauth(methods, reauthCodeTypesOf(error as AppError), { fromBackend }))) {
			throw new ReauthCancelled();
		}
		// It can also leave between the confirmation and this line.
		if (!session.isCurrent(sent)) throw new ReauthCancelled();
	}
	try {
		return await call();
	} catch (error) {
		// Refused again right after the player confirmed: say so, not "You're not signed in".
		if (isAppError(error) && reauthFlowsOf(error)) {
			throw new AppError({
				kind: 'forbidden',
				status: error.status,
				code: REAUTH_FAILED_CODE,
				message: REAUTH_FAILED,
				fields: {},
				cause: error
			});
		}
		throw error;
	}
}

export { REAUTH_FAILED_CODE };

/** A refusal right after a reauthentication. */
const REAUTH_FAILED = "We couldn't confirm it's you. Try again.";
