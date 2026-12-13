import type { CDPSession, Page } from '@playwright/test';
import { expect, test } from '../e2e/fixtures';

// Web push in the real app worker (frontend#340). The mock builds never run it (MSW owns the
// worker there), so this runs against the PUBLIC_API_MOCK=off build. With no backend there is no
// subscription: Chromium's DevTools protocol hands the worker a push directly. The worker's
// wording and links are unit tested in src/pwa/push.test.ts. Made-up OPEN Codes only.

// Chromium's headless shell refuses notification permission whatever is granted, so this spec
// runs the full Chromium in its new headless mode (`playwright install chromium` installs both).
test.use({ channel: 'chromium', permissions: ['notifications'] });

/** Wait until the service worker is active and controls this page. */
async function controlled(page: Page) {
	await page.evaluate(async () => {
		await navigator.serviceWorker.ready;
		if (navigator.serviceWorker.controller) return;
		await new Promise<void>((resolve) =>
			navigator.serviceWorker.addEventListener('controllerchange', () => resolve(), { once: true })
		);
	});
}

/** The DevTools id of the page's worker registration. */
async function registrationId(cdp: CDPSession, origin: string): Promise<string> {
	const found = new Promise<string>((resolve) => {
		cdp.on('ServiceWorker.workerRegistrationUpdated', ({ registrations }) => {
			const mine = registrations.find((r) => r.scopeURL.startsWith(origin) && !r.isDeleted);
			if (mine) resolve(mine.registrationId);
		});
	});
	await cdp.send('ServiceWorker.enable');
	return found;
}

/** The notifications the worker is showing: title, body and link. */
function shown(page: Page) {
	return page.evaluate(async () => {
		const registration = await navigator.serviceWorker.ready;
		const list = await registration.getNotifications();
		return list.map((n) => ({ title: n.title, body: n.body, data: n.data as unknown, tag: n.tag }));
	});
}

test('the worker shows a push with the words for its kind', async ({ page, context, baseURL }) => {
	await page.goto('/');
	await controlled(page);
	const origin = new URL(baseURL!).origin;

	const cdp = await context.newCDPSession(page);
	const id = await registrationId(cdp, origin);
	const deliver = (data: object) =>
		cdp.send('ServiceWorker.deliverPushMessage', {
			origin,
			registrationId: id,
			data: JSON.stringify(data)
		});

	// Deliver again until the notification shows: tags make a repeat replace the first, so it shows
	// once. Delivery through DevTools is a test shortcut and can be lost on a loaded runner, which
	// is not what this test checks (frontend#624).
	async function shownAfterPush(data: object, tag: string) {
		for (let attempt = 0; attempt < 5; attempt++) {
			await deliver(data);
			const until = Date.now() + 3000;
			while (Date.now() < until) {
				const found = (await shown(page)).find((n) => n.tag === tag);
				if (found) return found;
				await page.waitForTimeout(100);
			}
		}
		return undefined;
	}

	expect(
		await shownAfterPush(
			{ kind: 'match_confirmation_requested', url: '/matches/M-7QK2-H9WD-3NFA' },
			'/matches/M-7QK2-H9WD-3NFA'
		)
	).toEqual({
		title: 'A match needs your confirmation',
		body: 'Confirm the score, or dispute it if it is wrong.',
		data: { url: '/matches/M-7QK2-H9WD-3NFA' },
		tag: '/matches/M-7QK2-H9WD-3NFA'
	});

	// A grouped push, and a link off the app, both go to Notifications.
	expect(
		await shownAfterPush(
			{ kind: 'notifications', url: 'https://elsewhere.example/' },
			'/notifications'
		)
	).toEqual({
		title: 'You have new notifications',
		body: 'Open the app to see them.',
		data: { url: '/notifications' },
		tag: '/notifications'
	});
});
