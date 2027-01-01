/**
 * In-app notifications and web push (backend ADR 0075, frontend#340).
 *
 * - `GET me/notifications` lists the account's notifications, newest first, with how many are
 *   unread. Each has a kind and, for a match kind, the match's OPEN Code. It has no text and no
 *   names: `notificationCopy` words each kind, and the match page says which match it is. The
 *   list does not read each match.
 * - `notifications` is the app-wide list. The layout loads it once the player is signed in and
 *   resets it on a sign out or an account switch. It reads the list again (`readAgain()`) when the
 *   app comes back to the front. The nav shows a dot while one is unread, never
 *   a number, because Home's "Needs you" count already covers a match to confirm or vouch for.
 *   The unread number is on the Notifications page only.
 * - Opening a notification marks it read (`markRead`). A match kind opens the match page, and
 *   `data_export_ready` opens "Copy of your data", because the download link is only in the
 *   email (`notificationTarget`).
 * - Web push: `devicePush` holds "Allow notifications on this device" in Settings
 *   (`DevicePushSetting`). The browser holds the choice (its permission and subscription), and
 *   the app saves nothing of its own. The layout calls `check()` once signed in, which registers
 *   the subscription again so the backend keeps it, and `forget()` on a sign out or an account
 *   switch. The permission prompt opens only from the switch. The service worker words each push
 *   from its kind with `copy.ts`, the same words as the list (`src/pwa/push.ts`).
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
export {
	DevicePush,
	devicePush,
	deviceStatus,
	type DevicePushStatus
} from './device-push.svelte.js';
export { DEVICE_PUSH_COPY } from './push-wording.js';
export { default as DevicePushSetting } from './components/device-push-setting.svelte';
