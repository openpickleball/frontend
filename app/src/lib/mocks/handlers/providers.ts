import { csrfValid, allauthHttp as http, readJson, readObject } from '../http';
import { isOldEnough } from '../player-rules';
import { disconnect, disconnectRefusal, finishProviderSignup } from '../providers';
import {
	allauthCsrfFailed,
	allauthErrors,
	allauthJson,
	allauthStatus,
	authenticated,
	providerOut,
	reauthenticationRequired,
	required,
	unauthenticated,
	userOut,
	waysToReauthenticate,
	type AllauthIssue
} from '../responses';
import type { MockAccount, MockStore } from '../store';
import { SIGNUP_REFUSED, signupAgeIssues, signupDetails, text } from './allauth';

const SIGNUP = '/_allauth/{client}/v1/auth/provider/signup' as const;
const PROVIDERS = '/_allauth/{client}/v1/account/providers' as const;

const CONNECTED_OTHER: AllauthIssue = {
	code: 'connected_other',
	message: 'The third-party account is already connected to a different account.'
};
const REFUSALS = {
	account_not_found: 'Unknown account.',
	no_password: 'Your account has no password set up.'
} as const;

/**
 * Sign-in with a provider (backend ADR 0151, `apps/accounts/social_views.py`). The redirect itself
 * is a page load, which no handler sees: `answerProvider` stands in for it.
 */
export function createProviderHandlers(store: MockStore) {
	const accountsOut = (account: MockAccount) =>
		allauthJson(store, 200, {
			status: 200,
			data: (account.providers ?? []).map(({ provider, uid }) => ({
				uid,
				provider: providerOut(store, provider),
				display: 'A made-up name the app never shows'
			}))
		});

	return [
		http.get(SIGNUP, ({ response }) => {
			const pending = store.state.providerSignup;
			if (!pending) return response.untyped(allauthStatus(store, 409));
			const { provider, uid, email, verified } = pending;
			return response.untyped(
				allauthJson(store, 200, {
					status: 200,
					data: {
						user: { ...userOut(store, email), has_usable_password: false },
						account: {
							uid,
							provider: providerOut(store, provider),
							display: 'A made-up name the app never shows'
						},
						email: email ? [{ email, verified, primary: true }] : []
					}
				})
			);
		}),

		http.post(SIGNUP, async ({ request, cookies, response }) => {
			if (!csrfValid(request, cookies, store)) return response.untyped(allauthCsrfFailed(store));
			if (store.currentAccount() || !store.state.providerSignup) {
				return response.untyped(allauthStatus(store, 409));
			}
			const refuse = () => {
				store.refuseSignup();
				store.state.providerSignup = null;
				return response.untyped(allauthErrors(store, [SIGNUP_REFUSED]));
			};
			if (store.state.signupRefused) return refuse();
			const body = readObject(await readJson(request));
			const ageIssues = signupAgeIssues(body);
			if (ageIssues.length > 0) return response.untyped(allauthErrors(store, ageIssues));
			if (!isOldEnough(Number(body.birth_year), Number(body.birth_month))) return refuse();
			const email = text(body.email);
			const issues = email
				? store.emailIssues(email).map((issue) => ({ ...issue, param: 'email' }))
				: [required('email')];
			if (issues.length > 0 || !email) return response.untyped(allauthErrors(store, issues));
			const result = finishProviderSignup(store, email, signupDetails(body));
			if (result === 'connected_other') {
				return response.untyped(allauthErrors(store, [CONNECTED_OTHER]));
			}
			const account = store.currentAccount();
			return response.untyped(
				account
					? authenticated(store, account.email, store.state.session?.at ?? 0)
					: unauthenticated(store)
			);
		}),

		http.get(PROVIDERS, ({ response }) => {
			const account = store.currentAccount();
			return response.untyped(account ? accountsOut(account) : unauthenticated(store));
		}),

		http.delete(PROVIDERS, async ({ request, cookies, response }) => {
			if (!csrfValid(request, cookies, store)) return response.untyped(allauthCsrfFailed(store));
			const account = store.currentAccount();
			if (!account) return response.untyped(unauthenticated(store));
			const { provider, account: uid } = readObject(await readJson(request));
			const code = disconnectRefusal(account, provider, uid);
			if (code) return response.untyped(allauthErrors(store, [{ code, message: REFUSALS[code] }]));
			if (!store.recentlyReauthenticated()) {
				return response.untyped(
					reauthenticationRequired(store, account.email, waysToReauthenticate(account))
				);
			}
			disconnect(account, provider, uid);
			return response.untyped(accountsOut(account));
		})
	];
}
