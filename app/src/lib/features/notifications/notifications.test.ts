import { describe, expect, it, vi } from 'vitest';
import { AppError } from '#lib/api/index.js';
import { NotificationsView, type NotificationsApi } from './notifications.svelte.js';
import type { AppNotification, NotificationPage } from './services.js';

const notice = (handle: string, read = false): AppNotification => ({
	handle,
	kind: 'match_confirmation_requested',
	match: 'M-7QK2-H9WD-3NFA',
	createdAt: '2026-12-04T10:00:00Z',
	readAt: read ? '2026-12-04T10:01:00Z' : null
});

const pageOf = (items: AppNotification[], count = items.length): NotificationPage => ({
	items,
	count,
	unreadCount: items.filter((n) => n.readAt === null).length
});

function fakeCalls(over: Partial<NotificationsApi> = {}): NotificationsApi {
	return {
		list: vi.fn(async () => pageOf([notice('a'), notice('b'), notice('c', true)])),
		markRead: vi.fn(async () => {}),
		markAll: vi.fn(async () => 2),
		...over
	};
}

const network = () =>
	new AppError({ kind: 'network', status: null, code: 'network', fields: {}, message: 'offline' });

describe('NotificationsView', () => {
	it('loads the newest page and says a notification is unread', async () => {
		const view = new NotificationsView(fakeCalls());
		expect(view.unread).toBe(false);
		await view.load();
		expect(view.status).toBe('ready');
		expect(view.items.map((n) => n.handle)).toEqual(['a', 'b', 'c']);
		expect(view.unreadCount).toBe(2);
		expect(view.unread).toBe(true);
	});

	it('shares a load already on its way', async () => {
		const calls = fakeCalls();
		const view = new NotificationsView(calls);
		await Promise.all([view.load(), view.load()]);
		expect(calls.list).toHaveBeenCalledTimes(1);
	});

	it('keeps the reason a load failed, and shows no dot', async () => {
		const view = new NotificationsView(
			fakeCalls({ list: vi.fn(async () => Promise.reject(network())) })
		);
		await view.load();
		expect(view.status).toBe('error');
		expect(view.errorKind).toBe('network');
		expect(view.unread).toBe(false);
	});

	it('marks one read at once, then tells the backend', async () => {
		const calls = fakeCalls();
		const view = new NotificationsView(calls);
		await view.load();
		const marking = view.markRead('a');
		expect(view.items[0].readAt).not.toBeNull();
		expect(view.unreadCount).toBe(1);
		await marking;
		expect(calls.markRead).toHaveBeenCalledWith('a');
	});

	it('does not ask again for one already read', async () => {
		const calls = fakeCalls();
		const view = new NotificationsView(calls);
		await view.load();
		await view.markRead('c');
		expect(calls.markRead).not.toHaveBeenCalled();
		expect(view.unreadCount).toBe(2);
	});

	it('reads the list again when the backend refuses a mark', async () => {
		const calls = fakeCalls({ markRead: vi.fn(async () => Promise.reject(network())) });
		const view = new NotificationsView(calls);
		await view.load();
		await view.markRead('a');
		expect(calls.list).toHaveBeenCalledTimes(2);
		expect(view.items[0].readAt).toBeNull();
		expect(view.unreadCount).toBe(2);
	});

	it('marks all read', async () => {
		const view = new NotificationsView(fakeCalls());
		await view.load();
		expect(await view.markAllRead()).toBe(true);
		expect(view.unreadCount).toBe(0);
		expect(view.items.every((n) => n.readAt !== null)).toBe(true);
		expect(view.unread).toBe(false);
	});

	it('changes nothing when Mark all as read fails', async () => {
		const view = new NotificationsView(
			fakeCalls({ markAll: vi.fn(async () => Promise.reject(network())) })
		);
		await view.load();
		expect(await view.markAllRead()).toBe(false);
		expect(view.unreadCount).toBe(2);
		expect(view.markingAll).toBe(false);
	});

	it('adds older pages and skips one it already shows', async () => {
		const list = vi
			.fn<NotificationsApi['list']>()
			.mockResolvedValueOnce(pageOf([notice('a'), notice('b')], 4))
			// A new one came in, so 'b' moved down onto the second page.
			.mockResolvedValueOnce(pageOf([notice('b'), notice('c'), notice('d')], 5));
		const view = new NotificationsView(fakeCalls({ list }));
		await view.load();
		expect(view.hasMore).toBe(true);
		await view.loadMore();
		expect(list).toHaveBeenLastCalledWith(2);
		expect(view.items.map((n) => n.handle)).toEqual(['a', 'b', 'c', 'd']);
	});

	it('keeps the list when an older page fails', async () => {
		const list = vi
			.fn<NotificationsApi['list']>()
			.mockResolvedValueOnce(pageOf([notice('a')], 2))
			.mockRejectedValueOnce(network());
		const view = new NotificationsView(fakeCalls({ list }));
		await view.load();
		await view.loadMore();
		expect(view.moreErrorKind).toBe('network');
		expect(view.items).toHaveLength(1);
		expect(view.loadingMore).toBe(false);
	});

	it("drops a load that lands after a reset, so the next account never sees the last one's", async () => {
		let answer: (page: NotificationPage) => void = () => {};
		const list = vi.fn(() => new Promise<NotificationPage>((resolve) => (answer = resolve)));
		const view = new NotificationsView(fakeCalls({ list }));
		const loading = view.load();
		view.reset();
		answer(pageOf([notice('a')]));
		await loading;
		expect(view.status).toBe('loading');
		expect(view.items).toEqual([]);
		expect(view.unread).toBe(false);
	});

	it('keeps Load more usable when a load starts while an older page is on its way', async () => {
		let answerMore: (page: NotificationPage) => void = () => {};
		const list = vi
			.fn<NotificationsApi['list']>()
			.mockResolvedValueOnce(pageOf([notice('a')], 3))
			.mockImplementationOnce(() => new Promise((resolve) => (answerMore = resolve)))
			.mockResolvedValueOnce(pageOf([notice('a')], 3))
			.mockResolvedValueOnce(pageOf([notice('b')], 3));
		const view = new NotificationsView(fakeCalls({ list }));
		await view.load();
		const more = view.loadMore();
		expect(view.loadingMore).toBe(true);
		await view.load();
		answerMore(pageOf([notice('b')], 3));
		await more;
		// The older page is dropped, and the control works again.
		expect(view.loadingMore).toBe(false);
		expect(view.items.map((n) => n.handle)).toEqual(['a']);
		await view.loadMore();
		expect(view.items.map((n) => n.handle)).toEqual(['a', 'b']);
	});

	it('keeps Mark all usable and says it worked when a load starts meanwhile', async () => {
		let answerAll: (count: number) => void = () => {};
		const markAll = vi.fn(() => new Promise<number>((resolve) => (answerAll = resolve)));
		const view = new NotificationsView(fakeCalls({ markAll }));
		await view.load();
		const marking = view.markAllRead();
		expect(view.markingAll).toBe(true);
		await view.load();
		answerAll(2);
		expect(await marking).toBe(true);
		expect(view.markingAll).toBe(false);
		expect(view.unreadCount).toBe(0);
	});

	it('leaves the controls to the next account after a reset', async () => {
		let answerMore: (page: NotificationPage) => void = () => {};
		const list = vi
			.fn<NotificationsApi['list']>()
			.mockResolvedValueOnce(pageOf([notice('a')], 3))
			.mockImplementationOnce(() => new Promise((resolve) => (answerMore = resolve)));
		const view = new NotificationsView(fakeCalls({ list }));
		await view.load();
		const more = view.loadMore();
		view.reset();
		answerMore(pageOf([notice('b')], 3));
		await more;
		expect(view.loadingMore).toBe(false);
		expect(view.items).toEqual([]);
	});

	it('reads again in the background only once the list was read', async () => {
		const calls = fakeCalls();
		await new NotificationsView(calls).readAgain();
		expect(calls.list).not.toHaveBeenCalled();
	});

	it('keeps the list when a read in the background fails, and not when the page asked too', async () => {
		const list = vi
			.fn<NotificationsApi['list']>()
			.mockResolvedValueOnce(pageOf([notice('a')]))
			.mockRejectedValue(network());
		const view = new NotificationsView(fakeCalls({ list }));
		await view.load();
		await view.readAgain();
		expect([view.status, view.unread, view.errorKind]).toEqual(['ready', true, null]);
		void view.readAgain();
		await view.load();
		expect(list).toHaveBeenCalledTimes(3);
		expect([view.status, view.errorKind]).toEqual(['error', 'network']);
	});

	it('reads as many again as it shows, so the list gets no shorter', async () => {
		const many = Array.from({ length: 30 }, (_, index) => notice(`n${index}`));
		const list = vi.fn<NotificationsApi['list']>(async (offset, limit = 20) =>
			pageOf(many.slice(offset, offset + limit), many.length)
		);
		const view = new NotificationsView(fakeCalls({ list }));
		await view.load();
		await view.loadMore();
		expect(view.items).toHaveLength(30);
		await view.readAgain();
		expect(list).toHaveBeenLastCalledWith(0, 30);
		expect(view.items).toHaveLength(30);
	});

	it('leaves an older page that is on its way alone', async () => {
		let answerMore: (page: NotificationPage) => void = () => {};
		const list = vi
			.fn<NotificationsApi['list']>()
			.mockResolvedValueOnce(pageOf([notice('a')], 2))
			.mockImplementationOnce(() => new Promise((resolve) => (answerMore = resolve)));
		const view = new NotificationsView(fakeCalls({ list }));
		await view.load();
		const more = view.loadMore();
		await view.readAgain();
		expect(list).toHaveBeenCalledTimes(2);
		answerMore(pageOf([notice('b')], 2));
		await more;
		expect(view.items.map((n) => n.handle)).toEqual(['a', 'b']);
	});
});
