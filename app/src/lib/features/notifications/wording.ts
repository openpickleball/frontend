import { ROUTES } from '#lib/domain/index.js';
import type { AppNotification, NotificationKind } from './services.js';

/** What a notification row says: a title, then one line on what to do or what it means. */
export interface NotificationCopy {
	title: string;
	text: string;
}

/**
 * The wording for each kind. The backend sends no text and no names (ADR 0075), so neither does
 * the app: the match page says which match it is. `match_voided` (frontend#573) and
 * `match_void_disputed` have no words of their own yet, so each reads as a kind this version does
 * not know.
 */
export const NOTIFICATION_COPY: Readonly<
	Record<Exclude<NotificationKind, 'match_voided' | 'match_void_disputed'>, NotificationCopy>
> = {
	match_confirmation_requested: {
		title: 'A match needs your confirmation',
		text: 'Confirm the score, or dispute it if it is wrong.'
	},
	match_disputed: {
		title: 'A match was disputed',
		text: "It doesn't count while the dispute is open."
	},
	match_held: {
		title: 'A match is on hold',
		text: 'It may repeat another match. Vouch for it if it is right.'
	},
	match_recorded: {
		title: 'A match was recorded',
		text: 'It counts without the players confirming it.'
	},
	data_export_ready: {
		title: 'Your data export is ready',
		text: 'Use the link in the email we sent you.'
	}
};

/** For a kind this version of the app does not know yet. */
const UNKNOWN_COPY: NotificationCopy = {
	title: 'Something changed',
	text: 'Open it to see what.'
};

export function notificationCopy(kind: NotificationKind): NotificationCopy {
	const copy: Partial<Record<NotificationKind, NotificationCopy>> = NOTIFICATION_COPY;
	return (Object.hasOwn(copy, kind) && copy[kind]) || UNKNOWN_COPY;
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
