/**
 * In-app notifications (backend ADR 0075, frontend#340). Web push is a later change.
 *
 * - `GET me/notifications` lists the account's notifications, newest first, with how many are
 *   unread. Each has a kind and, for a match kind, the match's OPEN Code. It has no text and no
 *   names: `notificationCopy` words each kind, and the match page says which match it is. The
 *   list does not read each match.
 * - `notifications` is the app-wide list. The layout loads it once the player is signed in and
 *   resets it on a sign out or an account switch. The nav shows a dot while one is unread, never
 *   a number, because Home's "Needs you" count already covers a match to confirm or vouch for.
 *   The unread number is on the Notifications page only.
 * - Opening a notification marks it read (`markRead`). A match kind opens the match page, and
 *   `data_export_ready` opens "Copy of your data", because the download link is only in the
 *   email (`notificationTarget`).
 */
export {
	NOTIFICATIONS_PAGE_SIZE,
	listNotifications,
	markAllNotificationsRead,
	markNotificationRead,
	type AppNotification,
	type NotificationKind,
	type NotificationPage
} from './services.js';
export {
	NotificationsView,
	notifications,
	type NotificationsApi,
	type NotificationsStatus
} from './notifications.svelte.js';
export {
	NOTIFICATION_COPY,
	notificationCopy,
	notificationTarget,
	rowName,
	whenLabel,
	type NotificationCopy,
	type NotificationTarget
} from './wording.js';
export { default as NotificationsPage } from './components/notifications-view.svelte';
