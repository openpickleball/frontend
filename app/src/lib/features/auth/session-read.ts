/**
 * Read the session from allauth and put the answer in the store.
 */
import {
	allauthParams,
	api as appApi,
	toAppError,
	type AllauthFlow,
	type ApiOption
} from '#lib/api/index.js';
import { session, type MfaType, type Provider, type SessionState } from './session.svelte.js';
import { fail, settle, type Settled } from './allauth-call.js';
import { loadAccountState } from './account-state.js';

function userOf(data: unknown): { email: string | null; passwordless: boolean } {
	const user = (
		data as { data?: { user?: { email?: unknown; has_usable_password?: unknown } } } | undefined
	)?.data?.user;
	return {
		email: typeof user?.email === 'string' ? user.email : null,
		passwordless: user?.has_usable_password === false
	};
}

/** The provider of a sign-up that waits to be finished. Nothing else of the flow is read. */
function providerSignupOf(flows: readonly AllauthFlow[] | undefined): Provider | null {
	const flow = flows?.find((item) => item.id === 'provider_signup' && item.is_pending);
	return flow?.provider ? { id: flow.provider.id, name: flow.provider.name } : null;
}

/** What a pending two-factor step offers. A code from the app when it names nothing known. */
function mfaTypesOf(types: readonly string[] | undefined): MfaType[] {
	const known = (types ?? []).filter(
		(type): type is MfaType => type === 'totp' || type === 'recovery_codes' || type === 'webauthn'
	);
	return known.length > 0 ? known : ['totp'];
}

/** Read an allauth session answer: 200 signed in, 401 with flows, 410 no session. */
export function stateOf(result: Settled): SessionState {
	const { status } = result.response;
	if (status === 200) {
		const { email, passwordless } = userOf(result.data);
		if (email) return { status: 'signed_in', email, ...(passwordless ? { passwordless } : {}) };
		fail(result);
	}
	if (status === 401) {
		const { flows } = toAppError(result.error, result.response);
		const providerSignup = providerSignupOf(flows);
		const waiting = providerSignup ? { providerSignup } : {};
		const mfa = flows?.find((flow) => flow.id === 'mfa_authenticate' && flow.is_pending);
		if (mfa) return { status: 'pending_mfa', types: mfaTypesOf(mfa.types), ...waiting };
		const pending = flows?.some((flow) => flow.id === 'verify_email' && flow.is_pending);
		if (pending) return { status: 'pending_verification', ...waiting };
		return { status: 'signed_out', ...waiting };
	}
	if (status === 410) return { status: 'signed_out' };
	return fail(result);
}

/**
 * Put the backend's answer in the store. When it signs an account in (from anything else, or
 * as another account), read that account's state too, without waiting for it.
 */
export function applyState(
	state: SessionState,
	options: ApiOption,
	typedEmail?: string | null
): void {
	const newlySignedIn =
		state.status === 'signed_in' && !(session.isSignedIn && session.email === state.email);
	session.apply(state, typedEmail);
	if (newlySignedIn) void loadAccountState(options);
}

/**
 * Ask the backend who is signed in, and update the store. `dropped` means that the answer says
 * nothing: a sign out here is newer than the read, or is not confirmed, and only another try ends
 * that. The account here changed while the read was out (frontend#609): the answer may be about the
 * session before, so it is dropped too. Use this one to decide something from the answer.
 */
export async function readSession({ api = appApi }: ApiOption = {}): Promise<
	SessionState | { status: 'dropped' }
> {
	const revision = session.signOutRevision;
	const sent = session.mark();
	const state = stateOf(
		await settle(api.allauth.GET('/_allauth/{client}/v1/auth/session', { params: allauthParams }))
	);
	if (session.signOutPending || session.signOutRevision !== revision || !session.isCurrent(sent)) {
		return { status: 'dropped' };
	}
	applyState(state, { api });
	return state;
}

/**
 * `readSession` for a caller that only wants the store up to date. It resolves to `signed_out` for a
 * dropped answer too, which is not the backend's word: use `readSession` where that matters.
 */
export async function refreshSession(options: ApiOption = {}): Promise<SessionState> {
	const state = await readSession(options);
	return state.status === 'dropped' ? { status: 'signed_out' } : state;
}
