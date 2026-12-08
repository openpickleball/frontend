import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import { AppError } from '#lib/api/index.js';
import { NotificationsView, type NotificationsApi } from '../notifications.svelte.js';
import type { AppNotification, NotificationPage } from '../services.js';
import NotificationsPage from './notifications-view.svelte';

const recent = new Date(Date.now() - 12 * 60_000).toISOString();

const ITEMS: AppNotification[] = [
	{
		handle: 'n3',
		kind: 'match_confirmation_requested',
		match: 'M-7QK2-H9WD-3NFA',
		createdAt: recent,
		readAt: null
	},
	{ handle: 'n2', kind: 'match_held', match: 'M-H2ZA-6TQN-4CJA', createdAt: recent, readAt: null },
	{
		handle: 'n1',
		kind: 'data_export_ready',
		match: null,
		createdAt: '2026-11-30T09:00:00Z',
		readAt: '2026-11-30T09:05:00Z'
	}
];

const pageOf = (items: AppNotification[], count = items.length): NotificationPage => ({
	items,
	count,
	unreadCount: items.filter((n) => n.readAt === null).length
});

function viewWith(over: Partial<NotificationsApi> = {}) {
	const calls: NotificationsApi = {
		list: vi.fn(async () => pageOf(ITEMS)),
		// Never answers, so a click on a row doesn't race the test.
		markRead: vi.fn(() => new Promise<void>(() => {})),
		markAll: vi.fn(async () => 2),
		...over
	};
	return { view: new NotificationsView(calls), calls };
}

describe('NotificationsPage', () => {
	it('puts one line above the list header and none between it and the first row', async () => {
		const { view } = viewWith();
		render(NotificationsPage, { view });
		await expect.element(page.getByTestId('unread-count')).toBeVisible();
		// The component tests load no stylesheet, so this checks the classes.
		const header = page.getByTestId('unread-count').element().parentElement as HTMLElement;
		expect(header.classList.contains('border-t')).toBe(true);
		const items = document.querySelectorAll('ul[aria-label="Notifications"] > li');
		expect(items[0].classList.contains('border-t')).toBe(false);
		expect(items[1].classList.contains('not-first:border-t')).toBe(true);
	});

	it('lists each kind in words, unread first marked, with the unread count', async () => {
		const { view } = viewWith();
		render(NotificationsPage, { view });
		await expect.element(page.getByTestId('unread-count')).toHaveTextContent('2 unread');
		const rows = page.getByTestId('notification-row');
		await expect.element(rows.nth(0)).toHaveAttribute('href', '/matches/M-7QK2-H9WD-3NFA');
		await expect.element(rows.nth(0)).toHaveAttribute('data-unread', 'true');
		await expect
			.element(page.getByRole('link', { name: /^Unread\. A match needs your confirmation/ }))
			.toBeVisible();
		await expect
			.element(page.getByRole('link', { name: /^Unread\. A match is on hold/ }))
			.toBeVisible();
		// The data export opens Copy of your data: its link is only in the email.
		const exportRow = page.getByRole('link', { name: /^Your data export is ready/ });
		await expect.element(exportRow).toHaveAttribute('href', '/profile/data');
		await expect.element(rows.nth(2)).toHaveAttribute('data-unread', 'false');
	});

	it('marks a notification read when the player opens it', async () => {
		const { view, calls } = viewWith();
		render(NotificationsPage, { view });
		const row = page.getByTestId('notification-row').nth(1);
		await expect.element(row).toBeVisible();
		// Keep the test on this page: the click still runs the row's own handler.
		row.element().addEventListener('click', (event) => event.preventDefault());
		await row.click();
		expect(calls.markRead).toHaveBeenCalledWith('n2');
		await expect.element(page.getByTestId('unread-count')).toHaveTextContent('1 unread');
		await expect.element(row).toHaveAttribute('data-unread', 'false');
	});

	it('marks all read, then hides the button', async () => {
		const { view, calls } = viewWith();
		render(NotificationsPage, { view });
		await page.getByRole('button', { name: 'Mark all as read' }).click();
		expect(calls.markAll).toHaveBeenCalledTimes(1);
		await expect.element(page.getByTestId('unread-count')).toHaveTextContent('All read');
		await expect
			.element(page.getByRole('button', { name: 'Mark all as read' }))
			.not.toBeInTheDocument();
	});

	it('says when there are none', async () => {
		const { view } = viewWith({ list: vi.fn(async () => pageOf([])) });
		render(NotificationsPage, { view });
		await expect.element(page.getByRole('heading', { name: 'No notifications' })).toBeVisible();
		await expect
			.element(page.getByRole('button', { name: 'Mark all as read' }))
			.not.toBeInTheDocument();
	});

	it('says why the list did not load, and tries again', async () => {
		const list = vi
			.fn<NotificationsApi['list']>()
			.mockRejectedValueOnce(
				new AppError({ kind: 'server', status: 500, code: 'error', fields: {}, message: 'x' })
			)
			.mockResolvedValueOnce(pageOf(ITEMS));
		const { view } = viewWith({ list });
		render(NotificationsPage, { view });
		const alert = page.getByRole('alert');
		await expect.element(alert.getByText("Your notifications didn't load.")).toBeVisible();
		await alert.getByRole('button', { name: 'Try again' }).click();
		await expect.element(page.getByTestId('unread-count')).toHaveTextContent('2 unread');
	});

	it('shows older notifications on request', async () => {
		const list = vi
			.fn<NotificationsApi['list']>()
			.mockResolvedValueOnce(pageOf(ITEMS.slice(0, 2), 3))
			.mockResolvedValueOnce(pageOf(ITEMS.slice(2), 3));
		const { view } = viewWith({ list });
		render(NotificationsPage, { view });
		await page.getByRole('button', { name: 'Show older' }).click();
		await expect.element(page.getByTestId('notification-row').nth(2)).toBeVisible();
		await expect.element(page.getByRole('button', { name: 'Show older' })).not.toBeInTheDocument();
	});
});
