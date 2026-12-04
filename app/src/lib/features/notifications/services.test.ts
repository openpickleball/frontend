/**
 * The mock of `GET me/notifications`, `POST me/notifications/read-all` and
 * `POST me/notifications/{handle}/read` (backend ADR 0075), through the app's own services.
 */
import { describe, expect, it } from 'vitest';
import { allauthParams, type Api } from '#lib/api/index.js';
import { listNotifications, markAllNotificationsRead, markNotificationRead } from './services.js';
import {
	MOCK_PASSWORD,
	NOTIFICATIONS,
	ORGANIZER_EMAIL,
	VERIFIED_EMAIL
} from '#lib/mocks/fixtures.js';
import { cookieJarApi, useMockApi } from '#lib/mocks/node.js';

useMockApi();

async function signedIn(email = VERIFIED_EMAIL): Promise<Api> {
	const api = cookieJarApi();
	await api.allauth.DELETE('/_allauth/{client}/v1/auth/session', { params: allauthParams });
	const result = await api.allauth.POST('/_allauth/{client}/v1/auth/login', {
		params: allauthParams,
		body: { email, password: MOCK_PASSWORD }
	});
	expect(result.response.status).toBe(200);
	return api;
}

const mine = NOTIFICATIONS.filter((n) => n.email === VERIFIED_EMAIL);

describe('the notifications mock', () => {
	it('is a 401 when nobody is signed in', async () => {
		await expect(listNotifications(0, { api: cookieJarApi() })).rejects.toMatchObject({
			status: 401
		});
	});

	it('lists the made-up notifications newest first, with the unread count', async () => {
		const page = await listNotifications(0, { api: await signedIn() });
		expect(page.items.map((n) => n.handle)).toEqual(mine.map((n) => n.handle));
		expect(page.count).toBe(mine.length);
		expect(page.unreadCount).toBe(mine.filter((n) => !n.read).length);
		const exportReady = page.items.find((n) => n.kind === 'data_export_ready');
		expect(exportReady?.match).toBeNull();
		for (const n of page.items.filter((one) => one.kind !== 'data_export_ready')) {
			expect(n.match).toMatch(/^M-/);
		}
	});

	it('pages with limit and offset', async () => {
		const api = await signedIn();
		const page = await listNotifications(2, { limit: 2, api });
		expect(page.items.map((n) => n.handle)).toEqual(mine.slice(2, 4).map((n) => n.handle));
		expect(page.count).toBe(mine.length);
	});

	it('marks one read, and again changes nothing', async () => {
		const api = await signedIn();
		const [first] = (await listNotifications(0, { api })).items;
		await markNotificationRead(first.handle, { api });
		await markNotificationRead(first.handle, { api });
		const after = await listNotifications(0, { api });
		expect(after.items[0].readAt).not.toBeNull();
		expect(after.unreadCount).toBe(mine.filter((n) => !n.read).length - 1);
	});

	it("answers 404 for an unknown handle and for another account's", async () => {
		await expect(
			markNotificationRead('mock-notice-6', { api: await signedIn(ORGANIZER_EMAIL) })
		).rejects.toMatchObject({ status: 404 });
		await expect(
			markNotificationRead('no-such-notice', { api: await signedIn() })
		).rejects.toMatchObject({ status: 404 });
	});

	it('marks all read and says how many', async () => {
		const api = await signedIn();
		expect(await markAllNotificationsRead({ api })).toBe(mine.filter((n) => !n.read).length);
		expect((await listNotifications(0, { api })).unreadCount).toBe(0);
		expect(await markAllNotificationsRead({ api })).toBe(0);
	});

	it('has none for an account with no made-up notifications', async () => {
		const page = await listNotifications(0, { api: await signedIn(ORGANIZER_EMAIL) });
		expect(page).toEqual({ items: [], count: 0, unreadCount: 0 });
	});
});
