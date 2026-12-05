/**
 * The browser side of passkeys (WebAuthn). Only the platform's own JSON helpers are used
 * (`parseCreationOptionsFromJSON`, `parseRequestOptionsFromJSON` and `toJSON`), so the credential
 * the backend checks is always the browser's own JSON. A browser without them is treated as having
 * no passkeys: every passkey option is hidden and the password still works.
 *
 * Nothing here logs or keeps a credential, a challenge, a public key or a user handle.
 */

/**
 * Can this browser use a passkey with OPEN? It needs `PublicKeyCredential`, `navigator.credentials`
 * and the platform's JSON helpers (Chrome 129, Firefox 119, Safari and iOS 18.4).
 */
export function passkeysSupported(): boolean {
	const Credential: unknown = globalThis.PublicKeyCredential;
	if (typeof Credential !== 'function') return false;
	const helpers = Credential as Partial<typeof PublicKeyCredential>;
	return (
		typeof globalThis.navigator?.credentials?.create === 'function' &&
		typeof globalThis.navigator.credentials.get === 'function' &&
		typeof helpers.parseCreationOptionsFromJSON === 'function' &&
		typeof helpers.parseRequestOptionsFromJSON === 'function'
	);
}

/** The browser gave no credential back. Treated as a cancel. */
function noCredential(): DOMException {
	return new DOMException('No passkey was returned.', 'NotAllowedError');
}

/** The credential's JSON, for the backend. */
function toJson(credential: Credential | null): unknown {
	if (!(credential instanceof PublicKeyCredential)) throw noCredential();
	return credential.toJSON();
}

/**
 * Make a passkey with the backend's creation options (`creation_options.publicKey`). Resolves to
 * the new credential's JSON. Throws the browser's `DOMException` when it fails or is cancelled.
 */
export async function createPasskeyCredential(options: unknown): Promise<unknown> {
	const publicKey = PublicKeyCredential.parseCreationOptionsFromJSON(
		options as PublicKeyCredentialCreationOptionsJSON
	);
	return toJson(await navigator.credentials.create({ publicKey }));
}

/**
 * Use a passkey with the backend's request options (`request_options.publicKey`). Resolves to the
 * credential's JSON. Throws the browser's `DOMException` when it fails or is cancelled.
 */
export async function getPasskeyCredential(options: unknown): Promise<unknown> {
	const publicKey = PublicKeyCredential.parseRequestOptionsFromJSON(
		options as PublicKeyCredentialRequestOptionsJSON
	);
	try {
		return toJson(await navigator.credentials.get({ publicKey }));
	} catch (error) {
		// `InvalidStateError` means a passkey already on the device only when adding one (review C17).
		if (error instanceof DOMException && error.name === 'InvalidStateError') {
			throw new DOMException(error.message, 'UnknownError');
		}
		throw error;
	}
}

/** The player closed the browser's passkey sheet, or it timed out. Nothing changed. */
export const PASSKEY_CANCELLED = 'No passkey was used.';
/** Adding a passkey on a device that already holds one for OPEN. `get` never gives it. */
export const PASSKEY_EXISTS = 'This device already has a passkey for OPEN.';
/** Any other failure of the browser or the device. */
export const PASSKEY_FAILED = "Your device couldn't use a passkey.";

/**
 * What to tell the player when the browser's passkey step failed, or null when `error` did not
 * come from the browser (an `AppError` from the backend, say). Never the browser's own text.
 */
export function passkeyErrorMessage(error: unknown): string | null {
	if (!(error instanceof DOMException)) return null;
	if (error.name === 'NotAllowedError' || error.name === 'AbortError') return PASSKEY_CANCELLED;
	if (error.name === 'InvalidStateError') return PASSKEY_EXISTS;
	return PASSKEY_FAILED;
}
