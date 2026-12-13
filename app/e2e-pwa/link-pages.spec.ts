import { expect, test } from '../e2e/fixtures';

// The real build and its service worker (frontend#520): a link request's handle and the authorize
// address are in the addresses of these pages, and neither may reach a cache.
test('no cache holds the link pages or the authorize address', async ({ page }) => {
	await page.goto('/');
	await page.evaluate(() => navigator.serviceWorker.ready);
	await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
	const handle = 'a'.repeat(43);
	const authorize = '/oauth/authorize/?client_id=made-up&state=made-up-state';
	await page.goto(`/link/consent?request=${handle}`);
	await page.goto(`/link/continue?next=${encodeURIComponent(authorize)}`);
	const cached = await page.evaluate(async (address) => {
		await fetch(address).catch(() => {});
		const urls: string[] = [];
		for (const name of await caches.keys()) {
			for (const request of await (await caches.open(name)).keys()) urls.push(request.url);
		}
		return urls;
	}, authorize);
	expect(cached.length).toBeGreaterThan(0);
	expect(cached.filter((url) => /request=|next=|\/oauth\/|\/link\//.test(url))).toEqual([]);
});
