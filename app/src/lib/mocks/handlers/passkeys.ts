import { csrfValid, allauthHttp as http, readJson, readObject } from '../http';
import {
	allauthCsrfFailed,
	allauthErrors,
	allauthJson,
	allauthStatus,
	authenticated,
	incorrectCredential,
	mfaGuardRefusal,
	required,
	unauthenticated,
	type AllauthIssue
} from '../responses';
import {
	addPasskey,
	checkCredential,
	completeMfaWithPasskey,
	issueChallenge,
	loginWithPasskey,
	reauthenticateWithPasskey,
	removePasskeys,
	type MockPasskey,
	type WebauthnPurpose
} from '../passkeys';
import type { MockAccount, MockStore } from '../store';

const PASSKEYS = '/_allauth/{client}/v1/account/authenticators/webauthn' as const;

/** OPEN's fixed text for a passkey id not on the player's list (`UNKNOWN_PASSKEY`). */
const UNKNOWN_PASSKEY: AllauthIssue = {
	code: 'invalid',
	message: 'Select passkeys from your passkey list.'
};

/** OPEN's fixed text for a name that is not text (`PASSKEY_NAME_NOT_TEXT`). */
const PASSKEY_NAME_NOT_TEXT: AllauthIssue = {
	code: 'invalid',
	message: "Enter the passkey's name as text.",
	param: 'name'
};

/** A passkey's name is at most 100 characters (`AddPasskeyInput`, `UpdatePasskeyInput`). */
const PASSKEY_NAME_MAX = 100;

const nameTooLong = (): AllauthIssue => ({
	code: 'max_length',
	message: `Ensure this value has at most ${PASSKEY_NAME_MAX} characters.`,
	param: 'name'
});

/** The backend's fixed 409 text (`LAST_MFA_ADMIN_MESSAGE`). */
const LAST_MFA_ADMIN_MESSAGE =
	'You are the last admin with two-factor authentication of an organizer. ' +
	'Make another admin, or have one set up two-factor authentication, first.';

/** A WebAuthn passkey as OPEN lists it: by its opaque id, never the credential id. */
export function passkeyOut(passkey: MockPasskey) {
	return {
		type: 'webauthn' as const,
		id: passkey.id,
		name: passkey.name,
		created_at: passkey.createdAt,
		last_used_at: passkey.lastUsedAt,
		is_passwordless: true
	};
}

/** The page's origin: the mock serves the API on it, as the app calls it. */
const originOf = (request: Request): string => new URL(request.url).origin;

const PASSKEY_TIMEOUT_MS = 300_000;

/**
 * Creation options for a passkey on the page's host, with the backend's settings: a resident key
 * for `passwordless`, user verification required, and the account's passkeys excluded. The user
 * handle is made up, never an account id.
 */
function creationOptions(
	request: Request,
	account: MockAccount,
	challenge: string,
	passwordless: boolean
) {
	return {
		publicKey: {
			rp: { id: new URL(request.url).hostname, name: 'OPEN' },
			user: { id: 'bW9jay11c2VyLWhhbmRsZQ', name: account.email, displayName: account.email },
			challenge,
			pubKeyCredParams: [
				{ type: 'public-key', alg: -7 },
				{ type: 'public-key', alg: -257 }
			],
			timeout: PASSKEY_TIMEOUT_MS,
			excludeCredentials: (account.passkeys ?? []).map((p) => ({
				type: 'public-key',
				id: p.credentialId
			})),
			authenticatorSelection: passwordless
				? { residentKey: 'required', requireResidentKey: true, userVerification: 'required' }
				: { residentKey: 'discouraged', userVerification: 'preferred' },
			attestation: 'none'
		}
	};
}

/**
 * The passkey endpoints of allauth headless (backend `ManageWebAuthnView` and the passkey login
 * views, ADR 0056). Placed after the allauth handlers in `createHandlers`. Their paths overlap
 * with no other handler, so the order does not matter. The rules are in `../passkeys`.
 */
export function createPasskeyHandlers(store: MockStore) {
	const refused = (guard: Parameters<typeof mfaGuardRefusal>[1]): Response =>
		mfaGuardRefusal(store, guard);

	/** Request options for `purpose`, with a new challenge, on the page's host. */
	function requestOptionsResponse(
		request: Request,
		purpose: WebauthnPurpose,
		passkeys: MockPasskey[] | undefined
	): Response {
		const challenge = issueChallenge(store, purpose);
		return allauthJson(store, 200, {
			status: 200,
			data: {
				request_options: {
					publicKey: {
						challenge,
						rpId: new URL(request.url).hostname,
						allowCredentials: (passkeys ?? []).map((p) => ({
							type: 'public-key',
							id: p.credentialId
						})),
						userVerification: purpose === 'login' ? 'required' : 'preferred',
						timeout: PASSKEY_TIMEOUT_MS
					}
				}
			}
		});
	}

	return [
		// Passkeys (backend `ManageWebAuthnView` and the passkey login views, ADR 0056). Every
		// method of the passkey view checks the session rule and a recent reauthentication before
		// it reads any input, creation options included.

		http.get(PASSKEYS, ({ request, response }) => {
			const guard = store.guardMfaChange(true);
			if (!guard.ok) return response.untyped(refused(guard));
			const passwordless = new URL(request.url).searchParams.has('passwordless');
			const challenge = issueChallenge(store, 'add');
			return response.untyped(
				allauthJson(store, 200, {
					status: 200,
					data: {
						creation_options: creationOptions(request, guard.account, challenge, passwordless)
					}
				})
			);
		}),

		http.post(PASSKEYS, async ({ request, cookies, response }) => {
			if (!csrfValid(request, cookies, store)) return response.untyped(allauthCsrfFailed(store));
			const guard = store.guardMfaChange(true);
			if (!guard.ok) return response.untyped(refused(guard));
			const body = readObject(await readJson(request));
			if (body.name !== undefined && typeof body.name !== 'string') {
				return response.untyped(allauthErrors(store, [PASSKEY_NAME_NOT_TEXT]));
			}
			const name = typeof body.name === 'string' ? body.name.trim() : '';
			if ([...name].length > PASSKEY_NAME_MAX) {
				return response.untyped(allauthErrors(store, [nameTooLong()]));
			}
			if (body.credential === undefined) {
				return response.untyped(allauthErrors(store, [required('credential')]));
			}
			const id = checkCredential(store, 'add', body.credential, originOf(request));
			const added = id ? addPasskey(store, guard.account, name, id) : null;
			if (!added) return response.untyped(allauthErrors(store, [incorrectCredential()]));
			return response.untyped(
				allauthJson(store, 200, {
					status: 200,
					data: passkeyOut(added.passkey),
					meta: { recovery_codes_generated: added.recoveryCodesGenerated }
				})
			);
		}),

		http.put(PASSKEYS, async ({ request, cookies, response }) => {
			if (!csrfValid(request, cookies, store)) return response.untyped(allauthCsrfFailed(store));
			const guard = store.guardMfaChange(true);
			if (!guard.ok) return response.untyped(refused(guard));
			const body = readObject(await readJson(request));
			if (typeof body.name !== 'string') {
				return response.untyped(allauthErrors(store, [PASSKEY_NAME_NOT_TEXT]));
			}
			const name = body.name.trim();
			if (name === '') return response.untyped(allauthErrors(store, [required('name')]));
			if ([...name].length > PASSKEY_NAME_MAX) {
				return response.untyped(allauthErrors(store, [nameTooLong()]));
			}
			const passkey = guard.account.passkeys?.find((p) => p.id === body.id);
			if (!passkey) return response.untyped(allauthErrors(store, [UNKNOWN_PASSKEY]));
			passkey.name = name;
			return response.untyped(allauthJson(store, 200, { status: 200, data: passkeyOut(passkey) }));
		}),

		http.delete(PASSKEYS, async ({ request, cookies, response }) => {
			if (!csrfValid(request, cookies, store)) return response.untyped(allauthCsrfFailed(store));
			const guard = store.guardMfaChange(true);
			if (!guard.ok) return response.untyped(refused(guard));
			const sent = readObject(await readJson(request)).authenticators;
			const ids =
				Array.isArray(sent) && sent.length > 0 && sent.every((id) => typeof id === 'string')
					? (sent as string[])
					: null;
			const result = ids ? removePasskeys(store, guard.account, ids) : 'unknown';
			if (result === 'unknown') return response.untyped(allauthErrors(store, [UNKNOWN_PASSKEY]));
			if (result === 'last_mfa_admin') {
				return response.untyped(
					allauthJson(store, 409, {
						status: 409,
						errors: [{ message: LAST_MFA_ADMIN_MESSAGE, code: 'last_mfa_admin' }]
					})
				);
			}
			return response.untyped(allauthStatus(store, 200));
		}),

		http.get('/_allauth/{client}/v1/auth/webauthn/login', ({ request, response }) =>
			response.untyped(requestOptionsResponse(request, 'login', []))
		),

		http.post(
			'/_allauth/{client}/v1/auth/webauthn/login',
			async ({ request, cookies, response }) => {
				if (!csrfValid(request, cookies, store)) return response.untyped(allauthCsrfFailed(store));
				const credential = readObject(await readJson(request)).credential;
				if (credential === undefined) {
					return response.untyped(allauthErrors(store, [required('credential')]));
				}
				const id = checkCredential(store, 'login', credential, originOf(request));
				const result = id ? loginWithPasskey(store, id) : 'unknown';
				if (result === 'unknown') {
					return response.untyped(allauthErrors(store, [incorrectCredential()]));
				}
				if (result === 'unverified') return response.untyped(unauthenticated(store));
				const account = store.currentAccount();
				return response.untyped(
					authenticated(store, account?.email ?? '', store.state.session?.at ?? 0)
				);
			}
		),

		// allauth's stage views answer 401, signed out, once no stage is pending
		// (`AuthenticationStageAPIView.handle`), the options included.
		http.get('/_allauth/{client}/v1/auth/webauthn/authenticate', ({ request, response }) => {
			const account = store.pendingMfaAccount();
			if (!account) return response.untyped(unauthenticated(store));
			return response.untyped(requestOptionsResponse(request, 'authenticate', account.passkeys));
		}),

		http.post(
			'/_allauth/{client}/v1/auth/webauthn/authenticate',
			async ({ request, cookies, response }) => {
				if (!csrfValid(request, cookies, store)) return response.untyped(allauthCsrfFailed(store));
				if (!store.pendingMfaAccount()) return response.untyped(unauthenticated(store));
				const credential = readObject(await readJson(request)).credential;
				if (credential === undefined) {
					return response.untyped(allauthErrors(store, [required('credential')]));
				}
				const id = checkCredential(store, 'authenticate', credential, originOf(request));
				if (!id || !completeMfaWithPasskey(store, id)) {
					return response.untyped(allauthErrors(store, [incorrectCredential()]));
				}
				const account = store.currentAccount();
				return response.untyped(
					authenticated(store, account?.email ?? '', store.state.session?.at ?? 0)
				);
			}
		),

		http.get('/_allauth/{client}/v1/auth/webauthn/reauthenticate', ({ request, response }) => {
			const account = store.currentAccount();
			if (!account) return response.untyped(unauthenticated(store));
			return response.untyped(requestOptionsResponse(request, 'reauthenticate', account.passkeys));
		}),

		http.post(
			'/_allauth/{client}/v1/auth/webauthn/reauthenticate',
			async ({ request, cookies, response }) => {
				if (!csrfValid(request, cookies, store)) return response.untyped(allauthCsrfFailed(store));
				const account = store.currentAccount();
				if (!account) return response.untyped(unauthenticated(store));
				const credential = readObject(await readJson(request)).credential;
				if (credential === undefined) {
					return response.untyped(allauthErrors(store, [required('credential')]));
				}
				const id = checkCredential(store, 'reauthenticate', credential, originOf(request));
				if (!id || !reauthenticateWithPasskey(store, id)) {
					return response.untyped(allauthErrors(store, [incorrectCredential()]));
				}
				return response.untyped(authenticated(store, account.email, store.state.session?.at ?? 0));
			}
		)
	];
}
