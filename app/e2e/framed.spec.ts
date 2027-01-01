import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { expect, test } from './fixtures';

// The page around the frame comes from a server of its own. Chromium takes a page that
// `page.route` made up for one on the internet, and doesn't let it load a local address.
let outer: Server;

test.beforeEach(async () => {
	outer = createServer((request, response) => {
		const app = new URL(request.url!, 'http://outer').searchParams.get('app');
		response.setHeader('content-type', 'text/html');
		response.end(
			`<!doctype html><title>Outer</title><iframe title="Inner" src="${app}" width="400" height="700"></iframe>`
		);
	});
	await new Promise<void>((resolve) => outer.listen(0, '127.0.0.1', resolve));
});

test.afterEach(async () => {
	outer.closeAllConnections();
	await new Promise((resolve) => outer.close(resolve));
});

for (const { from, host } of [
	// As one openpb.org host is to another.
	{ from: 'the same site', host: 'sibling.localhost' },
	{ from: 'another site', host: '127.0.0.1' }
]) {
	test(`the app does not start in a frame on a page from ${from}`, async ({ page, baseURL }) => {
		const calls: string[] = [];
		page.on('request', (request) => {
			if (/^\/(api|_allauth)\//.test(new URL(request.url()).pathname)) calls.push(request.url());
		});
		const app = `http://app.localhost:${new URL(baseURL!).port}/players?q=secret`;
		const { port } = outer.address() as AddressInfo;
		await page.goto(`http://${host}:${port}/?app=${encodeURIComponent(app)}`);
		const frame = page.frameLocator('iframe');

		await expect(frame.getByRole('heading', { level: 1 })).toHaveText('OPEN needs its own tab');
		// The one thing to press.
		await expect(frame.locator('a, button, input')).toHaveCount(1);
		expect(calls).toEqual([]);

		const opened = page.waitForEvent('popup');
		await frame.getByRole('link', { name: 'Open OPEN in a new tab' }).click();
		const tab = await opened;
		// The app starts in its own tab, with nothing of the frame's address.
		await expect(tab.getByRole('main')).toBeVisible();
		await expect(tab.getByText('OPEN needs its own tab')).toHaveCount(0);
		expect(tab.url()).not.toContain('secret');
	});
}
