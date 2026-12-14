/**
 * Managing passkeys (backend ADR 0056): add, rename and remove. Every call to the passkey view
 * needs a session that passed two-factor and a recent reauthentication, creation options
 * included, so each one runs through `withReauth`, which asks the player and sends it once more.
 * Each reads the account state again after it, so `session.passkeys` and `session.mfaEnrolled`
 * come from the backend.
 *
 * A cancelled or failed passkey sheet throws the browser's `DOMException` (see
 * `passkeyErrorMessage`), not an `AppError`. Nothing here logs or keeps a credential.
 */
import { allauthParams, api as appApi, toAppError, type ApiOption } from '#lib/api/index.js';
import { withReauth } from './reauth.svelte.js';
import { loadAccountState, passkeyOptionsOf, type WebAuthnCredential } from './services.js';
import { session } from './session.svelte.js';
import { getRecoveryCodes } from './two-factor.js';
import { describeUserAgent } from './user-agent.js';
import { createPasskeyCredential } from './webauthn.js';

type Settled = { data?: unknown; error?: unknown; response: Response };

async function settle(call: Promise<Settled>): Promise<Settled> {
	try {
		return await call;
	} catch (cause) {
		throw toAppError(cause);
	}
}

function fail(result: Settled): never {
	throw toAppError(result.error, result.response);
}

const PASSKEYS = '/_allauth/{client}/v1/account/authenticators/webauthn' as const;

/** The longest passkey name the backend takes. */
export const PASSKEY_NAME_MAX = 100;

/**
 * The name for a passkey added with none: the browser and system, such as "Chrome on Android",
 * else "Passkey". The backend would name it allauth's "Master key" (review C20).
 */
export function defaultPasskeyName(userAgent: string): string {
	return describeUserAgent(userAgent) ?? 'Passkey';
}

/** This browser's user agent, or nothing where it can't be read. */
function userAgent(): string {
	try {
		return globalThis.navigator?.userAgent ?? '';
	} catch {
		return '';
	}
}

/** What adding a passkey gave: the new recovery codes when the backend made them, shown once. */
export type AddedPasskey = { codes: string[] | null; codesUnread: boolean };

/**
 * After an add or a remove, read the account's methods and memberships again rather than guess
 * them (review C7, C16), for the account that made the change only (review C8). An account with
 * a passkey, or one that just removed one, is not offered one.
 */
async function readAgain(email: string | null, api: ApiOption['api']): Promise<void> {
	if (!email || !session.isSignedIn || session.email !== email) return;
	session.passkeyOffer = false;
	session.passkeys = null;
	await loadAccountState({ api });
}

/**
 * Add a passkey that signs in alone (a discoverable one, `?passwordless`). An empty name becomes
 * `defaultPasskeyName`. The options, the browser's sheet and the add run as one step through
 * `withReauth`: a reauthentication between them would replace the session's one WebAuthn state,
 * so a retry starts a new ceremony (review C2). When it was the account's first method the
 * backend makes recovery codes, and this reads them to show once. `codesUnread` says they were
 * made but could not be read.
 */
export async function addPasskey(
	name: string,
	{ api = appApi }: ApiOption = {}
): Promise<AddedPasskey> {
	const email = session.isSignedIn ? session.email : null;
	const label = name.trim() || defaultPasskeyName(userAgent());
	const generated = await withReauth(async () => {
		const options = await settle(
			api.allauth.GET(PASSKEYS, { params: { ...allauthParams, query: { passwordless: true } } })
		);
		if (!options.response.ok) fail(options);
		const credential = (await createPasskeyCredential(
			passkeyOptionsOf(options.data, 'creation_options')
		)) as WebAuthnCredential;
		const result = await settle(
			api.allauth.POST(PASSKEYS, { params: allauthParams, body: { name: label, credential } })
		);
		if (!result.response.ok) fail(result);
		const meta = (result.data as { meta?: { recovery_codes_generated?: unknown } } | undefined)
			?.meta;
		return meta?.recovery_codes_generated === true;
	});
	await readAgain(email, api);
	if (!generated) return { codes: null, codesUnread: false };
	// Another account is signed in now: its codes are not this add's (review D4).
	if (!email || !session.isSignedIn || session.email !== email) {
		return { codes: null, codesUnread: true };
	}
	try {
		const read = await withReauth(() => getRecoveryCodes({ api }));
		// The backend lists the codes once: a read sent again after a lost answer gets none.
		if (!read || read.codes.length === 0) return { codes: null, codesUnread: true };
		return { codes: read.codes, codesUnread: false };
	} catch {
		return { codes: null, codesUnread: true };
	}
}

/** Rename a passkey by its id. A name the backend refuses is on `fields.name`. */
export async function renamePasskey(
	id: string,
	name: string,
	{ api = appApi }: ApiOption = {}
): Promise<void> {
	await withReauth(async () => {
		const result = await settle(
			api.allauth.PUT(PASSKEYS, { params: allauthParams, body: { id, name } })
		);
		if (!result.response.ok) fail(result);
	});
}

/**
 * Remove a passkey by its id. It ends the account's other sessions, and the last two-factor
 * method takes the recovery codes with it. A 409 `last_mfa_admin` is an `AppError` with the
 * backend's message, and nothing changes.
 */
export async function removePasskey(id: string, { api = appApi }: ApiOption = {}): Promise<void> {
	const email = session.isSignedIn ? session.email : null;
	await withReauth(async () => {
		const result = await settle(
			api.allauth.DELETE(PASSKEYS, { params: allauthParams, body: { authenticators: [id] } })
		);
		if (!result.response.ok) fail(result);
	});
	await readAgain(email, api);
}
