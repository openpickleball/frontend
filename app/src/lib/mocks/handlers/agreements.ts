import { acceptAgreements, agreementStatuses } from '../agreements';
import { openHttp as http, csrfValid, readJson, readObject } from '../http';
import { csrfFailed, unauthorized, validationError } from '../responses';
import type { MockStore } from '../store';

/**
 * The legal agreements (ADR 0082). Placed after the OPEN handlers in `createHandlers`, so the
 * `mfa_required` and agreements gates in `open.ts` run first. The gate lets these two operations
 * through while an account is held (`UNHELD` in `open.ts`). Their path
 * (`/accounts/me/agreements`) overlaps with no other handler. The rules are in `../agreements`.
 */
export function createAgreementHandlers(store: MockStore) {
	function guard(request: Request, cookies: Record<string, string | undefined>): Response | string {
		const account = store.currentAccount();
		if (!account) return unauthorized();
		if (!csrfValid(request, cookies, store)) return csrfFailed();
		return account.email;
	}

	return [
		// `get_agreements`: works while held.
		http.get('/api/v1/accounts/me/agreements', ({ request, cookies, response }) => {
			const email = guard(request, cookies);
			if (typeof email !== 'string') return response.untyped(email);
			return response(200).json({ agreements: agreementStatuses(store, email) });
		}),

		// `accept_agreements`: works while held. A 422 per refused field, and nothing recorded.
		http.post('/api/v1/accounts/me/agreements', async ({ request, cookies, response }) => {
			const email = guard(request, cookies);
			if (typeof email !== 'string') return response.untyped(email);
			const result = acceptAgreements(store, email, readObject(await readJson(request)));
			if (!result.ok) return response.untyped(validationError(result.issues));
			return response(200).json({ agreements: result.agreements });
		})
	];
}
