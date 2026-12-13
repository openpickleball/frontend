import { ROUTES } from '#lib/domain/index.js';
import { NOTIFICATION_COPY, copyForKind, type NotificationCopy } from './copy.js';
import type { AppNotification, NotificationKind } from './services.js';

export { NOTIFICATION_COPY, type NotificationCopy } from './copy.js';

/** Every kind but the two with no words yet has words. `wording.test.ts` checks there are no others. */
const _everyKind: Readonly<
	Record<Exclude<NotificationKind, 'match_voided' | 'match_void_disputed'>, NotificationCopy>
> = NOTIFICATION_COPY;
void _everyKind;

export function notificationCopy(kind: NotificationKind): NotificationCopy {
	return copyForKind(kind);
}

/**
 * Where a notification leads, as a route and its code: the match page for a match kind, and
 * "Copy of your data" for the data export, whose download link is only in the email. A match
 * kind with no code goes to Matches.
 */
export type NotificationTarget =
	| { route: '/matches/[code]'; code: string }
	| { route: typeof ROUTES.profileData | typeof ROUTES.matches };

export function notificationTarget(notification: AppNotification): NotificationTarget {
	if (notification.match) return { route: '/matches/[code]', code: notification.match };
	return { route: notification.kind === 'data_export_ready' ? ROUTES.profileData : ROUTES.matches };
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const startOfDay = (date: Date) =>
	new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();

/**
 * When it came, short: "Just now", "12 min ago", "2 h ago", "Yesterday", then the day, such as
 * "7 Nov", in the device's time zone. A time in the future (a clock that is off) is "Just now".
 */
export function whenLabel(createdAt: string, now: Date = new Date()): string {
	const date = new Date(createdAt);
	if (Number.isNaN(date.getTime())) return '';
	const minutes = Math.floor((now.getTime() - date.getTime()) / 60_000);
	if (minutes < 1) return 'Just now';
	if (minutes < 60) return `${minutes} min ago`;
	const today = startOfDay(now);
	if (date.getTime() >= today) return `${Math.floor(minutes / 60)} h ago`;
	const yesterday = startOfDay(new Date(today - 1));
	if (date.getTime() >= yesterday) return 'Yesterday';
	return `${date.getDate()} ${MONTHS[date.getMonth()]}`;
}

/**
 * The row link's name: whether it is unread, what it says and when, such as "Unread. A match was
 * disputed. It doesn't count while the dispute is open. 2 h ago".
 */
export function rowName(notification: AppNotification, now: Date = new Date()): string {
	const { title, text } = notificationCopy(notification.kind);
	const when = whenLabel(notification.createdAt, now);
	const parts = [title, text, when]
		.filter(Boolean)
		.map((part) => part.replace(/\.$/, ''))
		.join('. ');
	return notification.readAt === null ? `Unread. ${parts}` : parts;
}
