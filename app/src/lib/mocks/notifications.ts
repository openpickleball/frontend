import type { components } from '../api/generated/open';
import { now } from './clock';
import type { MockNotification, MockStore } from './store';

/**
 * In-app notifications (backend ADR 0075): making one, the list and the read marks. They take the
 * shared store, as `events.ts` does. `store.notify` delegates to `makeNotification`, so the
 * store's own callers and `event-matches.ts` keep calling it. The handlers are in
 * `handlers/notifications.ts`.
 */

/** Make an unread notification for the account, as the backend's `notify()` does. */
export function makeNotification(
	store: MockStore,
	email: string,
	kind: MockNotification['kind'],
	match: string | null
): MockNotification {
	const state = store.state;
	const counter = (state.notificationCounter ?? 0) + 1;
	state.notificationCounter = counter;
	const notification: MockNotification = {
		email,
		handle: `mock-notice-new-${counter}`,
		kind,
		match,
		createdAt: Math.floor(now()),
		readAt: null
	};
	(state.notifications ??= []).push(notification);
	return notification;
}

/**
 * `list_my_notifications`: the account's notifications, newest first, a page of them, with
 * how many there are and how many are unread.
 */
export function listNotifications(
	store: MockStore,
	email: string,
	limit: number,
	offset: number
): components['schemas']['NotificationListOut'] {
	const mine = (store.state.notifications ?? []).filter((n) => n.email === email).reverse();
	return {
		items: mine.slice(offset, offset + limit).map((n) => ({
			handle: n.handle,
			kind: n.kind,
			match: n.match,
			created_at: new Date(n.createdAt * 1000).toISOString(),
			read_at: n.readAt === null ? null : new Date(n.readAt * 1000).toISOString()
		})),
		count: mine.length,
		unread_count: mine.filter((n) => n.readAt === null).length
	};
}

/**
 * `mark_notification_read`: false for an unknown handle and for another account's, which
 * the backend answers with the same 404. Marking it again changes nothing.
 */
export function markNotificationRead(store: MockStore, email: string, handle: string): boolean {
	const notification = (store.state.notifications ?? []).find(
		(n) => n.email === email && n.handle === handle
	);
	if (!notification) return false;
	notification.readAt ??= Math.floor(now());
	return true;
}

/** `mark_all_notifications_read`: how many of the account's unread ones it marked. */
export function markAllNotificationsRead(store: MockStore, email: string): number {
	let marked = 0;
	for (const n of store.state.notifications ?? []) {
		if (n.email === email && n.readAt === null) {
			n.readAt = Math.floor(now());
			marked++;
		}
	}
	return marked;
}
