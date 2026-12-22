import { now } from './clock';
import type { MockAccount, MockStore, SignupDetails } from './store';

/**
 * Sign-in with a provider in the mock (backend ADR 0151): the provider's answer, the sign-up that
 * waits to be finished, and the connected accounts. Off unless a test or `window.__openMock.edit`
 * puts a provider in `state.providers`. The handlers are in `handlers/providers.ts`.
 */

/** What the provider says about the person. Only the address is ever used, as the suggestion. */
export type ProviderAnswer = { provider: string; uid: string; email: string; verified: boolean };

/** A provider sign-up that waits for its details, in this browser session. */
export type PendingProviderSignup = ProviderAnswer;

function holderOf(store: MockStore, { provider, uid }: ProviderAnswer): MockAccount | undefined {
	return store.state.accounts.find((account) =>
		account.providers?.some((own) => own.provider === provider && own.uid === uid)
	);
}

/**
 * Stands in for the whole round trip, which the mocks can't answer because it is a page load: what
 * the backend does with the provider's answer. Returns the `error` that the app's callback address
 * would get, or null.
 */
export function answerProvider(
	store: MockStore,
	answer: ProviderAnswer,
	process: 'login' | 'connect' = 'login'
): string | null {
	const { state } = store;
	if (!state.providers?.some(({ id }) => id === answer.provider)) return 'unknown';
	const holder = holderOf(store, answer);
	if (process === 'connect') {
		const account = store.currentAccount();
		if (!account) return 'permission_denied';
		if (!store.recentlyReauthenticated()) return 'reauthentication_required';
		if (holder && holder !== account) return 'connected_other';
		if (!holder) connect(account, answer);
		return null;
	}
	if (holder) {
		if (holder.verified) store.startLogin(holder);
		else {
			state.pendingEmail = holder.email;
			store.sendMail('verify_email', holder.email);
		}
		return null;
	}
	if (state.signupRefused) return 'signup_closed';
	state.session = null;
	state.providerSignup = { ...answer };
	return null;
}

function connect(account: MockAccount, { provider, uid }: ProviderAnswer): void {
	account.providers = [...(account.providers ?? []), { provider, uid, connectedAt: now() }];
}

/**
 * Finish the sign-up that waits, once its details are checked. An address the provider verified
 * signs in at once and makes the player. Any other, a taken one too, gets email sign-up's answer.
 */
export function finishProviderSignup(
	store: MockStore,
	email: string,
	details: SignupDetails
): 'signed_in' | 'pending' | 'connected_other' {
	const { state } = store;
	const pending = state.providerSignup;
	if (!pending || holderOf(store, pending)) {
		state.providerSignup = null;
		return 'connected_other';
	}
	const address = email.trim().toLowerCase();
	const taken = store.accountByEmail(address) !== undefined;
	const verified = pending.verified && pending.email.toLowerCase() === address;
	store.signup(email, null, details, !taken && verified);
	state.providerSignup = null;
	const account = store.accountByEmail(address);
	if (taken || !account) return 'pending';
	connect(account, pending);
	if (!verified) return 'pending';
	store.createPlayerFromSignup(account);
	store.startLogin(account);
	return 'signed_in';
}

/** `DELETE account/providers`: allauth checks the last way to sign in before the confirmation. */
export function disconnectRefusal(
	account: MockAccount,
	provider: unknown,
	uid: unknown
): 'account_not_found' | 'no_password' | null {
	const own = account.providers ?? [];
	if (!own.some((row) => row.provider === provider && row.uid === uid)) return 'account_not_found';
	return own.length === 1 && account.password === null ? 'no_password' : null;
}

export function disconnect(account: MockAccount, provider: unknown, uid: unknown): void {
	account.providers = (account.providers ?? []).filter(
		(row) => row.provider !== provider || row.uid !== uid
	);
}
