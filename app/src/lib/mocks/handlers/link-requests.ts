import { openHttp as http, csrfValid } from '../http';
import {
	approveLink,
	denyLink,
	linkRequest,
	removeLinkedApp,
	linkedApps,
	type LinkAnswer
} from '../link-requests';
import { csrfFailed, ninjaError, notFound, unauthorized } from '../responses';
import type { MockStore } from '../store';

/**
 * Log in with OPEN link requests and the linked apps (ADR 0115 and 0117). Placed after the OPEN
 * handlers in `createHandlers`, so the `mfa_required` and agreements gates in `open.ts` run
 * first. Their paths (`/me/link-requests/*` and `/me/linked-apps*`) overlap with no other
 * handler. The rules are in `../link-requests`.
 */
export function createLinkRequestHandlers(store: MockStore) {
	/** An answer to a link request as the backend sends it. */
	function linkRefusal(answer: Extract<LinkAnswer, { ok: false }>): Response {
		return answer.kind === 'not_found'
			? notFound()
			: ninjaError(403, 'link_not_allowed', answer.message);
	}

	function guard(request: Request, cookies: Record<string, string | undefined>): Response | string {
		const account = store.currentAccount();
		if (!account) return unauthorized();
		if (!csrfValid(request, cookies, store)) return csrfFailed();
		return account.email;
	}

	return [
		// `get_link_request`: another account's, an ended, a used and an unknown one are one 404.
		http.get('/api/v1/me/link-requests/{handle}', ({ request, cookies, params, response }) => {
			const email = guard(request, cookies);
			if (typeof email !== 'string') return response.untyped(email);
			const link = linkRequest(store, params.handle, email);
			return link ? response(200).json(link) : response.untyped(notFound());
		}),

		// `approve_link_request` and `deny_link_request`: each works once.
		http.post(
			'/api/v1/me/link-requests/{handle}/approve',
			({ request, cookies, params, response }) => {
				const email = guard(request, cookies);
				if (typeof email !== 'string') return response.untyped(email);
				const answer = approveLink(store, params.handle, email);
				if (!answer.ok) return response.untyped(linkRefusal(answer));
				return response(200).json({ redirect_to: answer.redirectTo });
			}
		),
		http.post(
			'/api/v1/me/link-requests/{handle}/deny',
			({ request, cookies, params, response }) => {
				const email = guard(request, cookies);
				if (typeof email !== 'string') return response.untyped(email);
				const answer = denyLink(store, params.handle, email);
				if (!answer.ok) return response.untyped(linkRefusal(answer));
				return response(200).json({ redirect_to: answer.redirectTo });
			}
		),

		// `list_linked_apps`: a plain list, oldest first.
		http.get('/api/v1/me/linked-apps', ({ request, cookies, response }) => {
			const email = guard(request, cookies);
			if (typeof email !== 'string') return response.untyped(email);
			return response(200).json(linkedApps(store, email));
		}),

		// `revoke_linked_app`: another account's, a removed and an unknown one are one 404.
		http.delete('/api/v1/me/linked-apps/{client_id}', ({ request, cookies, params, response }) => {
			const email = guard(request, cookies);
			if (typeof email !== 'string') return response.untyped(email);
			if (!removeLinkedApp(store, params.client_id, email)) return response.untyped(notFound());
			return response(204).empty();
		})
	];
}
