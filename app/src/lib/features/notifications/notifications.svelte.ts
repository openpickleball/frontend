import { isAppError, type AppErrorKind } from '#lib/api/index.js';
import {
	NOTIFICATIONS_PAGE_SIZE,
	NOTIFICATIONS_MAX_PAGE,
	listNotifications as appListNotifications,
	markAllNotificationsRead as appMarkAll,
	markNotificationRead as appMarkRead,
	readStamp,
	type AppNotification,
	type NotificationPage
} from './services.js';

export type NotificationsStatus = 'loading' | 'ready' | 'error';

/** The calls the list makes, swappable in tests. */
export interface NotificationsApi {
	/** `limit` is the page size when left out. */
	list(offset: number, limit?: number): Promise<NotificationPage>;
	markRead(handle: string): Promise<void>;
	markAll(): Promise<number>;
}

const appCalls: NotificationsApi = {
	list: (offset, limit) => appListNotifications(offset, { limit }),
	markRead: (handle) => appMarkRead(handle),
	markAll: () => appMarkAll()
};

const errorKind = (error: unknown): AppErrorKind => (isAppError(error) ? error.kind : 'server');

/**
 * The signed-in account's notifications, newest first, and how many are unread. The layout
 * loads it once the player is signed in, for the nav's unread dot, and the Notifications page
 * loads it again when it opens. One list for both, so the dot and the page agree.
 *
 * Marking read changes the list at once and then tells the backend. If the backend refuses,
 * the list is read again, so it shows what the backend has. When the account changes, `reset()`
 * empties it and drops any answer still on its way.
 */
export class NotificationsView {
	status = $state<NotificationsStatus>('loading');
	/** Why the last load failed. Null otherwise. */
	errorKind = $state<AppErrorKind | null>(null);
	items = $state.raw<AppNotification[]>([]);
	/** How many notifications the account has, loaded or not. */
	count = $state(0);
	unreadCount = $state(0);
	/** An older page is on its way. */
	loadingMore = $state(false);
	/** Why the last older page failed. Null otherwise. */
	moreErrorKind = $state<AppErrorKind | null>(null);
	/** "Mark all as read" is on its way. */
	markingAll = $state(false);
	/** Why the last "Mark all as read" failed, or null. */
	markAllErrorKind = $state<AppErrorKind | null>(null);
	/** When the list was last read, in ms. Null while it was never read. */
	readAt: number | null = null;

	#calls: NotificationsApi;
	#pending: Promise<void> | null = null;
	/** The read on its way is a `readAgain()` that no `load()` joined. */
	#quiet = false;
	/** Bumped by every read, to drop the older of two list reads. */
	#run = 0;
	/** Bumped only by `reset()`, to drop answers meant for another account. */
	#account = 0;

	constructor(calls: NotificationsApi = appCalls) {
		this.#calls = calls;
	}

	/** A notification is unread, as far as the app knows. False while loading or after a failure. */
	get unread(): boolean {
		return this.status === 'ready' && this.unreadCount > 0;
	}

	/** Older notifications are still to load. */
	get hasMore(): boolean {
		return this.items.length < this.count;
	}

	/**
	 * Read the newest page again. A load already on its way is shared, so the layout and the page
	 * ask once between them. It never throws: read `status` and `errorKind`.
	 */
	load(): Promise<void> {
		this.#quiet = false;
		// The list stays on screen while it is read again. Only the first read shows loading.
		if (this.status !== 'ready') this.status = 'loading';
		return this.#share();
	}

	/**
	 * Read the list again in the background, such as when the app comes back to the front. What the
	 * player sees stays as it is until the answer comes, and when the read fails. As many are read as
	 * are shown, so a list with older pages doesn't get shorter. Nothing while the list was never
	 * read, or while an older page is on its way.
	 */
	async readAgain(): Promise<void> {
		if (this.readAt === null || this.loadingMore) return;
		if (!this.#pending) this.#quiet = true;
		await this.#share();
	}

	#share(): Promise<void> {
		if (!this.#pending) {
			const pending = this.#read().finally(() => {
				if (this.#pending === pending) this.#pending = null;
			});
			this.#pending = pending;
		}
		return this.#pending;
	}

	async #read(): Promise<void> {
		const run = ++this.#run;
		this.readAt = Date.now();
		const shown = Math.min(this.items.length, NOTIFICATIONS_MAX_PAGE);
		try {
			const page = await (this.#quiet && shown > NOTIFICATIONS_PAGE_SIZE
				? this.#calls.list(0, shown)
				: this.#calls.list(0));
			if (run !== this.#run) return;
			this.#take(page, page.items);
			this.errorKind = null;
			this.moreErrorKind = null;
			this.status = 'ready';
		} catch (error) {
			if (run !== this.#run || this.#quiet) return;
			this.errorKind = errorKind(error);
			this.status = 'error';
		}
	}

	#take(page: NotificationPage, items: AppNotification[]): void {
		this.items = items;
		this.count = page.count;
		this.unreadCount = page.unreadCount;
	}

	/** Add the next older page under the list. It never throws: read `moreErrorKind`. */
	async loadMore(): Promise<void> {
		if (this.loadingMore || this.status !== 'ready' || !this.hasMore) return;
		const account = this.#account;
		const run = this.#run;
		this.loadingMore = true;
		this.moreErrorKind = null;
		try {
			const page = await this.#calls.list(this.items.length);
			// A newer read of the list replaced the page this one was meant to follow.
			if (account !== this.#account || run !== this.#run) return;
			// A notification that came in meanwhile moves the rest down: skip the ones already shown.
			const known = this.items.map((item) => item.handle);
			this.#take(page, [
				...this.items,
				...page.items.filter((item) => !known.includes(item.handle))
			]);
		} catch (error) {
			if (account !== this.#account || run !== this.#run) return;
			this.moreErrorKind = errorKind(error);
		} finally {
			if (account === this.#account) this.loadingMore = false;
		}
	}

	/** Mark one notification read, for when the player opens it. It never throws. */
	async markRead(handle: string): Promise<void> {
		const item = this.items.find((one) => one.handle === handle);
		if (!item || item.readAt !== null) return;
		const account = this.#account;
		const now = readStamp();
		this.items = this.items.map((one) => (one.handle === handle ? { ...one, readAt: now } : one));
		this.unreadCount = Math.max(0, this.unreadCount - 1);
		try {
			await this.#calls.markRead(handle);
		} catch {
			if (account === this.#account) await this.load();
		}
	}

	/** Mark every notification read. Resolves false when the backend refused, and changes nothing. */
	async markAllRead(): Promise<boolean> {
		if (this.markingAll) return false;
		const account = this.#account;
		this.markingAll = true;
		this.markAllErrorKind = null;
		try {
			await this.#calls.markAll();
			if (account !== this.#account) return false;
			const now = readStamp();
			this.items = this.items.map((one) => (one.readAt === null ? { ...one, readAt: now } : one));
			this.unreadCount = 0;
			return true;
		} catch (error) {
			if (account === this.#account) this.markAllErrorKind = errorKind(error);
			return false;
		} finally {
			if (account === this.#account) this.markingAll = false;
		}
	}

	/** Forget the list, for a sign out or an account switch. Answers still on their way are dropped. */
	reset(): void {
		this.#account++;
		this.#run++;
		this.#pending = null;
		this.readAt = null;
		this.status = 'loading';
		this.errorKind = null;
		this.items = [];
		this.count = 0;
		this.unreadCount = 0;
		this.loadingMore = false;
		this.moreErrorKind = null;
		this.markingAll = false;
		this.markAllErrorKind = null;
	}
}

/** The app-wide list. */
export const notifications = new NotificationsView();
