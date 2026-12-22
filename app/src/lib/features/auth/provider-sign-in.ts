/**
 * Sign-in with a provider such as Google or Facebook (frontend#765, backend ADR 0151): which
 * providers to offer, the round trip to one, finishing a sign-up that started there, and the
 * accounts connected to the player's own.
 *
 * How it goes. A press sends a real form to the backend, which redirects to the provider. The
 * provider sends the player back to the backend, and that to `ROUTES.providerCallback`, where the
 * session says what comes next: signed in, a code, an email to verify, or details to finish a
 * sign-up (`session.providerSignup`).
 *
 * Nothing shows until a provider is live. It has to be in the app's own list (`providers.ts`, whose
 * origins the page's `form-action` allows) and in the backend's config. The list is empty now, so no
 * call is made either.
 *
 * What the provider says about the person is never read, except the address it suggests. The app
 * stores nothing: the backend keeps the address to come back to.
 */
import {
	AppError,
	allauthParams,
	api as appApi,
	readCsrfToken,
	toAppError,
	type AllauthComponents,
	type ApiOption
} from '#lib/api/index.js';
import { ROUTES } from '#lib/domain/index.js';
import { fail, settle, type Settled } from './allauth-call.js';
import { forgetUnclearOnSignIn } from './delete-account.js';
import { holdsLinkAddress, safeNext } from './guard.js';
import { PROVIDERS } from './providers.js';
import { applyState, readSession, stateOf } from './session-read.js';
import type { Provider, SessionState } from './session.svelte.js';
import { alreadySignedIn } from './sign-in.js';

/** Where the form goes. The backend answers with the redirect to the provider. */
const REDIRECT_PATH = '/_allauth/browser/v1/auth/provider/redirect';

/**
 * The providers the app can send a player to. allauth's `dummy` stands in for them where the mocks
 * are (dev, tests and mock builds). A production build has no trace of it: `__API_MOCKS__` is
 * `false` there, and naming it in the line itself lets the build drop the word.
 */
export function knownProviderIds(mocks = __API_MOCKS__): string[] {
	return [...PROVIDERS.map(({ id }) => id), ...(__API_MOCKS__ && mocks ? ['dummy'] : [])];
}

type OfferOptions = ApiOption & {
	/** The providers the app knows. For tests. */
	known?: readonly string[];
};

/**
 * The providers to show a button for: those the app knows and the backend redirects to. Throws when
 * the config can't be read. A backend without provider sign-in gives none.
 */
export async function offeredProviders({
	api = appApi,
	known = knownProviderIds()
}: OfferOptions = {}): Promise<Provider[]> {
	if (known.length === 0) return [];
	const result = await settle(
		api.allauth.GET('/_allauth/{client}/v1/config', { params: allauthParams })
	);
	if (!result.response.ok) fail(result);
	const rows: unknown = (
		result.data as { data?: { socialaccount?: { providers?: unknown } } } | undefined
	)?.data?.socialaccount?.providers;
	return (Array.isArray(rows) ? (rows as unknown[]) : []).flatMap((row) => {
		const provider = providerOf(row);
		const flows = (row as { flows?: unknown } | null)?.flows;
		const redirects = Array.isArray(flows) && flows.includes('provider_redirect');
		return provider && redirects && known.includes(provider.id) ? [provider] : [];
	});
}

function providerOf(value: unknown): Provider | null {
	const { id, name } = (value ?? {}) as { id?: unknown; name?: unknown };
	return typeof id === 'string' && typeof name === 'string' ? { id, name } : null;
}

/** Where the backend sends the player back to, with `next` when it is safe to go there. */
export function callbackUrl(next: string | null | undefined): string {
	const safe = safeNext(next);
	const path = ROUTES.providerCallback;
	return safe && safe !== '/' ? `${path}?next=${encodeURIComponent(safe)}` : path;
}

const problem = (kind: 'not_found' | 'server', code: string, message: string) =>
	new AppError({ kind, status: null, code, message, fields: {} });

/**
 * Leave for the provider. It reads the config first, because once the form is sent a failure is a
 * bare page of the backend: this shows that there is a connection and that the provider is still on,
 * and it sets the CSRF cookie. It throws, and sends nothing, when any of that is not so.
 *
 * The page may still be here for a while after it resolves. `wanted` says whether the page that asked
 * still wants to leave.
 */
export async function startRoundTrip(
	provider: string,
	{
		process,
		next,
		wanted = () => true,
		...options
	}: OfferOptions & {
		process: 'login' | 'connect';
		next: string | null;
		wanted?: () => boolean;
	}
): Promise<void> {
	const offered = await offeredProviders(options);
	if (!wanted()) return;
	if (!offered.some(({ id }) => id === provider)) {
		throw problem(
			'not_found',
			'provider_off',
			process === 'connect'
				? "You can't connect this account right now. Try again later."
				: "You can't sign in this way right now. Use another way."
		);
	}
	const token = readCsrfToken(document.cookie);
	if (!token) {
		throw problem(
			'server',
			'no_csrf_token',
			"We couldn't start the sign-in. Check that your browser allows cookies, then try again."
		);
	}
	showOnlyOrigin();
	forgetLinkAddress();
	send({ provider, process, callback_url: callbackUrl(next), csrfmiddlewaretoken: token });
}

/**
 * Pages whose address holds a secret set `no-referrer`. A form post then has `Origin: null`, which
 * the backend's CSRF check refuses. With `strict-origin` the backend and the provider see the app's
 * origin and never a path. The last policy added to the page is the one that counts.
 */
function showOnlyOrigin(): void {
	const meta = document.createElement('meta');
	meta.name = 'referrer';
	meta.content = 'strict-origin';
	document.head.append(meta);
}

/**
 * This page stays in the history behind the provider's. When its address holds a link request, the
 * authorize address or an invite, that has to go, from the address and from the router's copy of it
 * in the entry's state.
 */
function forgetLinkAddress(): void {
	const { location, history } = window;
	if (!holdsLinkAddress(location)) return;
	const bare = location.origin + location.pathname;
	const state = JSON.stringify(history.state ?? null).replaceAll(
		JSON.stringify(location.href),
		JSON.stringify(bare)
	);
	history.replaceState(JSON.parse(state), '', bare);
}

/** A real form, because the answer is a redirect to another site. A fetch can't follow it. */
function send(fields: Record<string, string>): void {
	const form = document.createElement('form');
	form.method = 'post';
	form.action = REDIRECT_PATH;
	form.hidden = true;
	for (const [name, value] of Object.entries(fields)) {
		const input = document.createElement('input');
		input.type = 'hidden';
		input.name = name;
		input.value = value;
		form.append(input);
	}
	document.body.append(form);
	form.submit();
	form.remove();
}

/** The code when the sign-up that waited is over: finished, refused or too old. */
export const SIGNUP_GONE = 'signup_gone';

/**
 * The address the provider suggests for the sign-up that waits, empty when it gave none, and whether
 * the provider verified it. Null when no sign-up waits. The rest of the answer is never read.
 */
export async function pendingProviderEmail({ api = appApi }: ApiOption = {}): Promise<{
	email: string;
	verified: boolean;
} | null> {
	const result = await settle(
		api.allauth.GET('/_allauth/{client}/v1/auth/provider/signup', { params: allauthParams })
	);
	if (result.response.status === 409) return null;
	if (!result.response.ok) fail(result);
	const rows: unknown = (result.data as { data?: { email?: unknown } } | undefined)?.data?.email;
	const own = (Array.isArray(rows) ? (rows as unknown[]) : []).filter(
		(row): row is { email: string; verified?: unknown; primary?: unknown } =>
			typeof (row as { email?: unknown } | null)?.email === 'string'
	);
	const first = own.find((row) => row.primary === true) ?? own[0];
	return { email: first?.email ?? '', verified: first?.verified === true };
}

/** What finishing sends: email sign-up's body without a password. */
export type ProviderSignupDetails = AllauthComponents['schemas']['ProviderSignup'];

/**
 * Create the account. Resolves to `signed_in` when the provider verified the address, otherwise to
 * `pending_verification`, also for an address that already has an account. `SIGNUP_GONE` means that
 * nothing waits any more. An age the backend refuses is `signup_refused`, as in `signup`.
 */
export async function finishProviderSignup(
	details: ProviderSignupDetails,
	{ api = appApi }: ApiOption = {}
): Promise<SessionState> {
	const result = await settle(
		api.allauth.POST('/_allauth/{client}/v1/auth/provider/signup', {
			params: allauthParams,
			body: details
		})
	);
	const conflict = result.response.status === 409;
	const state = conflict ? await alreadySignedIn(result, { api }) : stateOf(result);
	if (state.status === 'signed_out') {
		if (conflict) throw problem('not_found', SIGNUP_GONE, 'This sign-up is no longer open.');
		fail(result);
	}
	// After a 409 the email that waits is an older sign-up's, so nothing was sent to this address.
	applyState(state, { api }, conflict ? null : details.email);
	forgetUnclearOnSignIn(state);
	return state;
}

/**
 * Drop the sign-up that waits. It stays here when the backend didn't confirm, to try again. The only
 * way to drop it ends the session, so it asks who is signed in first: when another tab signed in, it
 * drops nothing and the store has that account.
 */
export async function endProviderSignup({ api = appApi }: ApiOption = {}): Promise<void> {
	const now = await readSession({ api });
	if (now.status === 'signed_in') return;
	if (now.status === 'dropped') {
		throw problem('server', 'session_unread', "We couldn't check your sign-in. Try again.");
	}
	const result = await settle(
		api.allauth.DELETE('/_allauth/{client}/v1/auth/session', { params: allauthParams })
	);
	const state = stateOf(result);
	if (state.status !== 'signed_out') fail(result);
	applyState(state, { api });
}

/** An account the player can sign in with. `uid` is only for `disconnectAccount`: never show it. */
export type ConnectedAccount = { uid: string; provider: Provider };

function connectedOf(result: Settled): ConnectedAccount[] {
	if (!result.response.ok) fail(result);
	const rows: unknown = (result.data as { data?: unknown } | undefined)?.data;
	const accounts = Array.isArray(rows)
		? (rows as unknown[]).map((row) => {
				const { uid, provider } = (row ?? {}) as { uid?: unknown; provider?: unknown };
				const own = providerOf(provider);
				return typeof uid === 'string' && own ? { uid, provider: own } : null;
			})
		: [null];
	if (accounts.includes(null)) {
		throw toAppError(new SyntaxError('The connected accounts have an unexpected shape.'));
	}
	return accounts as ConnectedAccount[];
}

/** The accounts the player can sign in with, without the name each provider has for the person. */
export async function listConnectedAccounts({ api = appApi }: ApiOption = {}): Promise<
	ConnectedAccount[]
> {
	return connectedOf(
		await settle(
			api.allauth.GET('/_allauth/{client}/v1/account/providers', { params: allauthParams })
		)
	);
}

/**
 * Disconnect one. Resolves to those left. The backend refuses the last way to sign in
 * (`no_password`, `no_verified_email`), and one that is not there (`account_not_found`). Run it
 * through `withReauth`.
 */
export async function disconnectAccount(
	{ uid, provider }: ConnectedAccount,
	{ api = appApi }: ApiOption = {}
): Promise<ConnectedAccount[]> {
	return connectedOf(
		await settle(
			api.allauth.DELETE('/_allauth/{client}/v1/account/providers', {
				params: allauthParams,
				body: { provider: provider.id, account: uid }
			})
		)
	);
}
