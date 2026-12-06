import { agreements } from './agreements.svelte.js';
import { session } from './session.svelte.js';
import { passkeysSupported } from './webauthn.js';

/**
 * Whether the sign-in page shows the passkey step before going on (frontend#475): after a sign-in
 * that did not use a passkey (`session.passkeyOffer`), where the browser can use one, for an
 * account known to have none, and not while the agreements notice holds the account. Read it
 * after `loadAccountState()`, because `session.passkeys` is null until then.
 */
export function passkeyStepDue(): boolean {
	return (
		passkeysSupported() &&
		session.isSignedIn &&
		session.passkeyOffer &&
		session.passkeys === 0 &&
		agreements.status === 'clear'
	);
}
