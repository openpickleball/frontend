import { openHttp as http, csrfValid } from '../http';
import {
	listNotifications,
	markAllNotificationsRead,
	markNotificationRead
} from '../notifications';
import { csrfFailed, notFound, unauthorized, validationError } from '../responses';
import type { MockStore } from '../store';
import { pageQuery } from '../validation';

/**
 * The in-app notifications (ADR 0075). Placed after the OPEN handlers in `createHandlers`, so the
 * `mfa_required` and agreements gates in `open.ts` run first. Their paths (`/me/notifications`,
 * `/me/notifications/read-all` and `/me/notifications/{handle}/read`) overlap with no other
 * handler. The rules are in `../notifications`.
 */
export function createNotificationHandlers(store: MockStore) {
	function guard(request: Request, cookies: Record<string, string | undefined>): Response | string {
		const account = store.currentAccount();
		if (!account) return unauthorized();
		if (!csrfValid(request, cookies, store)) return csrfFailed();
		return account.email;
	}

	return [
		// `list_my_notifications` (ADR 0075): newest first, with the unread count.
		http.get('/api/v1/me/notifications', ({ request, cookies, response }) => {
			const email = guard(request, cookies);
			if (typeof email !== 'string') return response.untyped(email);
			const url = new URL(request.url);
			const page = pageQuery(url.searchParams.get('limit'), url.searchParams.get('offset'));
			if (!page.ok) return response.untyped(validationError(page.issues));
			return response(200).json(
				listNotifications(store, email, page.value.limit, page.value.offset)
			);
		}),

		// `mark_all_notifications_read`: how many it marked.
		http.post('/api/v1/me/notifications/read-all', ({ request, cookies, response }) => {
			const email = guard(request, cookies);
			if (typeof email !== 'string') return response.untyped(email);
			return response(200).json({ marked: markAllNotificationsRead(store, email) });
		}),

		// `mark_notification_read`: an unknown handle and another account's get the same 404.
		http.post(
			'/api/v1/me/notifications/{handle}/read',
			({ request, cookies, params, response }) => {
				const email = guard(request, cookies);
				if (typeof email !== 'string') return response.untyped(email);
				if (!markNotificationRead(store, email, params.handle)) {
					return response.untyped(notFound());
				}
				return response(204).empty();
			}
		)
	];
}
