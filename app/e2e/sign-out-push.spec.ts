import { MOCK_PASSWORD, VERIFIED_EMAIL } from '../src/lib/mocks/fixtures';
import { expect, test } from './fixtures';
import { signIn } from './helpers';

// A lost sign out leaves push off on this device (frontend#652). The browser's push is a stand-in.

const OFF = 'Notifications are now off on this device. You can allow them again in Settings.';

test('staying signed in after a lost sign out says that notifications are off', async ({
	page
}) => {
	await page.addInitScript(() => {
		Object.defineProperty(Notification, 'permission', { get: () => 'granted' });
		const subscription = {
			endpoint: 'https://push.example.com/made-up',
			options: { applicationServerKey: null },
			toJSON: () => ({
				endpoint: 'https://push.example.com/made-up',
				keys: { p256dh: 'made-up', auth: 'made-up' }
			}),
			unsubscribe: async () => {
				sessionStorage.setItem('made-up-push', 'off');
				return true;
			}
		};
		const on = () => sessionStorage.getItem('made-up-push') !== 'off';
		PushManager.prototype.getSubscription = async () =>
			(on() ? subscription : null) as PushSubscription | null;
		PushManager.prototype.subscribe = async () => subscription as unknown as PushSubscription;
	});
	await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
	await page.goto('/settings');
	await expect(
		page.getByRole('switch', { name: 'Allow notifications on this device' })
	).toBeChecked();
	await page.evaluate(() => {
		const real = window.fetch;
		window.fetch = async (input, init) => {
			const request = new Request(input, init);
			if (request.method === 'DELETE' && request.url.endsWith('/auth/session'))
				throw new TypeError('made-up lost connection');
			return real(request);
		};
	});
	await page.getByRole('main').getByRole('button', { name: 'Sign out', exact: true }).click();
	await expect(page.getByText("We couldn't confirm that you're signed out.")).toBeVisible();
	await expect(page.getByText(OFF)).toHaveCount(0);
	await page.reload();
	await expect(page.getByText("You're still signed in.")).toBeVisible();
	await expect(page.getByText(OFF)).toBeVisible();
	await page.getByRole('link', { name: 'Stay signed in' }).click();
	await expect(page).toHaveURL('/');
});
