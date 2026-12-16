import { HttpResponse } from 'msw';
import { openHttp as http, csrfValid, readJson, readObject } from '../http';
import { dataExportThrottled, requestDataExport, takeDataExport } from '../data-export';
import {
	csrfFailed,
	notFound,
	reauthenticationRequiredOpen,
	throttled,
	unauthorized,
	validationError
} from '../responses';
import type { MockStore } from '../store';

/**
 * A player's data export: the request and the one time download. Placed after the OPEN handlers
 * in `createHandlers`, so the `mfa_required` and agreements gates in `open.ts` run first. Their
 * paths (`/me/export` and `/me/export/download`) overlap with no other handler. The rules are in
 * `../data-export`.
 */
export function createDataExportHandlers(store: MockStore) {
	function guard(request: Request, cookies: Record<string, string | undefined>): Response | string {
		const account = store.currentAccount();
		if (!account) return unauthorized();
		if (!csrfValid(request, cookies, store)) return csrfFailed();
		return account.email;
	}

	return [
		// `request_data_export`, after the `mfa_required` catch-all above and `guard`. A recent
		// reauthentication comes first, then the account's few requests a day (429 with
		// Retry-After). The export is built at once and its link is in the outbox.
		http.post('/api/v1/me/export', ({ request, cookies, response }) => {
			const email = guard(request, cookies);
			if (typeof email !== 'string') return response.untyped(email);
			if (!store.recentlyReauthenticated()) {
				return response.untyped(reauthenticationRequiredOpen());
			}
			if (dataExportThrottled(store, email)) {
				const refusal = throttled();
				refusal.headers.set('Retry-After', '86400');
				return response.untyped(refusal);
			}
			return response(202).json({ requested_at: requestDataExport(store, email) });
		}),

		// `download_data_export`: no reauthentication. The account's own key works once; any
		// other key, used, unknown or another account's, gets the same 404.
		http.post('/api/v1/me/export/download', async ({ request, cookies, response }) => {
			const email = guard(request, cookies);
			if (typeof email !== 'string') return response.untyped(email);
			const key = readObject(await readJson(request)).key;
			if (typeof key !== 'string') {
				return response.untyped(
					validationError([{ field: 'body.key', code: 'missing', message: 'Field required' }])
				);
			}
			const data = takeDataExport(store, email, key);
			if (!data) return response.untyped(notFound());
			return response.untyped(
				HttpResponse.json(data, {
					status: 200,
					headers: { 'Content-Disposition': 'attachment; filename="open-data-export.json"' }
				})
			);
		})
	];
}
