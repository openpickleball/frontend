/**
 * Managing passkeys (backend ADR 0056): add, rename and remove. Every call to the passkey view
 * needs a session that passed two-factor and a recent reauthentication, creation options
 * included, so each one runs through `withReauth`, which asks the player and sends it once more.
 * Each keeps `session.passkeys` and `session.mfaEnrolled` current.
 *
 * A cancelled or failed passkey sheet throws the browser's `DOMException` (see
 * `passkeyErrorMessage`), not an `AppError`. Nothing here logs or keeps a credential.
 */
import { allauthParams, api as appApi, toAppError, type ApiOption } from '#lib/api/index.js';
import { withReauth } from './reauth.svelte.js';
import { passkeyOptionsOf, type WebAuthnCredential } from './services.js';
import { session } from './session.svelte.js';
import { getRecoveryCodes } from './two-factor.js';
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

/** What adding a passkey gave: the new recovery codes when the backend made them, shown once. */
export type AddedPasskey = { codes: string[] | null; codesUnread: boolean };

/**
 * Add a passkey that signs in alone (a discoverable one, `?passwordless`). An empty name is fine:
 * the backend keeps it empty. When it was the account's first method the backend makes recovery
 * codes, and this reads them to show once. `codesUnread` says they were made but could not be read.
 */
export async function addPasskey(
	name: string,
	{ api = appApi }: ApiOption = {}
): Promise<AddedPasskey> {
	const options = await withReauth(async () => {
		const result = await settle(
			api.allauth.GET(PASSKEYS, { params: { ...allauthParams, query: { passwordless: true } } })
		);
		if (!result.response.ok) fail(result);
		return passkeyOptionsOf(result.data, 'creation_options');
	});
	const credential = (await createPasskeyCredential(options)) as WebAuthnCredential;
	const generated = await withReauth(async () => {
		const result = await settle(
			api.allauth.POST(PASSKEYS, { params: allauthParams, body: { name, credential } })
		);
		if (!result.response.ok) fail(result);
		const meta = (result.data as { meta?: { recovery_codes_generated?: unknown } } | undefined)
			?.meta;
		return meta?.recovery_codes_generated === true;
	});
	session.passkeys = (session.passkeys ?? 0) + 1;
	session.mfaEnrolled = true;
	session.passkeyOffer = false;
	if (!generated) return { codes: null, codesUnread: false };
	try {
		const codes = await withReauth(() => getRecoveryCodes({ api }));
		return { codes: codes?.codes ?? null, codesUnread: false };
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
	await withReauth(async () => {
		const result = await settle(
			api.allauth.DELETE(PASSKEYS, { params: allauthParams, body: { authenticators: [id] } })
		);
		if (!result.response.ok) fail(result);
	});
	const left = Math.max((session.passkeys ?? 1) - 1, 0);
	session.passkeys = left;
	session.mfaEnrolled = left > 0 || session.totp === true;
}
