import {
	LINK_HANDLES,
	MOCK_PASSWORD,
	VERIFIED_EMAIL,
	LINK_REQUESTS
} from '../src/lib/mocks/fixtures';
import { expect, test } from './fixtures';
import { signIn } from './helpers';

// Found in the live drive of Connected apps (frontend#277): on a phone, the page scrolled to the
// removal message and the sticky top bar covered its first line, which names the app.
test('the removal message is clear of the top bar on a phone', async ({ page }) => {
	await page.setViewportSize({ width: 320, height: 568 });
	await page
		.context()
		.route(/^https:\/\/[a-z-]+\.example\//, (route) =>
			route.fulfill({ contentType: 'text/html', body: '<title>Platform</title><h1>Platform</h1>' })
		);
	await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
	for (const handle of [LINK_HANDLES.longNames, LINK_HANDLES.platform]) {
		await page.goto(`/link/consent?request=${handle}`);
		await page.getByRole('button', { name: 'Allow', exact: true }).click();
		await expect(page.getByRole('heading', { level: 1, name: 'Platform' })).toBeVisible();
	}
	await page.goto('/profile/connected-apps');
	// The first of two, so the page is only a little scrolled when the message shows above the list.
	const name = LINK_REQUESTS.find((r) => r.handle === LINK_HANDLES.longNames)!.application;
	await page.getByRole('button', { name: `Remove access for ${name}`, exact: true }).click();
	await page
		.getByRole('alertdialog')
		.getByRole('button', { name: 'Remove access', exact: true })
		.click();
	const message = page.getByRole('status').filter({ hasText: 'is no longer linked' });
	await expect(message).toBeVisible();
	await expect(page.getByRole('alertdialog')).toHaveCount(0);
	const bar = page.getByRole('banner');
	await expect
		.poll(async () => (await message.boundingBox())!.y - (await bar.boundingBox())!.height)
		.toBeGreaterThanOrEqual(0);
});
