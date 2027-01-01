import { api as appApi, unwrap, type ApiOption, type OpenComponents } from '#lib/api/index.js';

/** What a notification is about. The app words each one (`notificationCopy`). */
export type NotificationKind = OpenComponents['schemas']['NotificationKind'];

/**
 * One in-app notification (backend ADR 0075). It holds no text and no names: only its kind and,
 * for a match kind, the match's OPEN Code. Named so it never shadows the browser's
 * `Notification`.
 */
export interface AppNotification {
	/** For marking it read. */
	handle: string;
	kind: NotificationKind;
	/** The match's OPEN Code, or null for `data_export_ready`. */
	match: string | null;
	createdAt: string;
	/** Null while unread. */
	readAt: string | null;
}

/** A page of notifications, newest first, with how many there are and how many are unread. */
export interface NotificationPage {
	items: AppNotification[];
	count: number;
	unreadCount: number;
}

/** The time to show as `readAt` when the app marks a notification read, before the next read. */
export function readStamp(): string {
	return new Date().toISOString();
}

/** Notifications per page, the API's default. */
export const NOTIFICATIONS_PAGE_SIZE = 20;

/** The most notifications the API gives in one page. */
export const NOTIFICATIONS_MAX_PAGE = 100;

/** One page of the signed-in account's notifications, newest first. */
export async function listNotifications(
	offset = 0,
	{ limit = NOTIFICATIONS_PAGE_SIZE, api = appApi }: { limit?: number } & ApiOption = {}
): Promise<NotificationPage> {
	const dto = await unwrap(
		api.open.GET('/api/v1/me/notifications', { params: { query: { limit, offset } } })
	);
	return {
		items: dto.items.map((item) => ({
			handle: item.handle,
			kind: item.kind,
			match: item.match,
			createdAt: item.created_at,
			readAt: item.read_at
		})),
		count: dto.count,
		unreadCount: dto.unread_count
	};
}

/** Mark one notification read. Marking it again changes nothing. A 404 is an `AppError`. */
export async function markNotificationRead(
	handle: string,
	{ api = appApi }: ApiOption = {}
): Promise<void> {
	await unwrap(
		api.open.POST('/api/v1/me/notifications/{handle}/read', { params: { path: { handle } } })
	);
}

/** Mark every unread notification read. Resolves with how many it marked. */
export async function markAllNotificationsRead({ api = appApi }: ApiOption = {}): Promise<number> {
	const { marked } = await unwrap(api.open.POST('/api/v1/me/notifications/read-all'));
	return marked;
}

/** Whether the backend sends web push, and the key to subscribe with (null while off). */
export interface PushConfig {
	enabled: boolean;
	publicKey: string | null;
}

/** `get_push_config`. */
export async function getPushConfig({ api = appApi }: ApiOption = {}): Promise<PushConfig> {
	const dto = await unwrap(api.open.GET('/api/v1/push/config'));
	return { enabled: dto.enabled, publicKey: dto.public_key };
}

/** What `PushSubscription.toJSON()` gives, in the shape `register_push_subscription` takes. */
export type PushSubscriptionBody = OpenComponents['schemas']['PushSubscriptionIn'];

/**
 * Register this device's subscription for the signed-in account. Sent again each time the app
 * opens signed in, so the backend keeps it (it drops one after 60 days without). 409 `push_off`
 * while the backend's push is off.
 */
export async function registerPushSubscription(
	subscription: PushSubscriptionBody,
	{ api = appApi }: ApiOption = {}
): Promise<void> {
	await unwrap(api.open.POST('/api/v1/me/push-subscriptions', { body: subscription }));
}

/** Remove this device's subscription. 204 whether or not the account had it. */
export async function removePushSubscription(
	endpoint: string,
	{ api = appApi }: ApiOption = {}
): Promise<void> {
	await unwrap(api.open.DELETE('/api/v1/me/push-subscriptions', { body: { endpoint } }));
}
