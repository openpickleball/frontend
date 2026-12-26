import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { MOCK_PASSWORD, VERIFIED_EMAIL } from '../src/lib/mocks/fixtures';
import { signIn } from './helpers';
import { codeOf, seedPartners } from './partner-matches';

// Your results with each partner (frontend#800) show as soon as the list does. The app may still
// be reading whose page it is, or that read may fail. Runs against PUBLIC_API_MOCK=all, signed in
// as the made-up player Tamsin Vale.

const MINE = `/players/${codeOf('tamsin')}/insights/partners`;

const section = (page: Page) => page.getByRole('region', { name: 'Partners', exact: true });
const best = (page: Page) =>
	section(page)
		.getByRole('list', { name: 'Best results together', exact: true })
		.getByRole('listitem');

/** From the next page load on, `GET me/player` waits for `release`, or fails. */
async function ownPlayer(page: Page, how: 'waits' | 'fails') {
	await page.addInitScript((how) => {
		const real = window.fetch;
		window.fetch = async (input, init) => {
			const url = new URL(input instanceof Request ? input.url : String(input), location.href);
			if (url.pathname !== '/api/v1/me/player') return real(input, init);
			if (how === 'fails') {
				const body = { code: 'server_error', message: 'Made up.', errors: [] };
				return Response.json(body, { status: 500 });
			}
			await new Promise((resolve) => addEventListener('e2e-release', resolve, { once: true }));
			return real(input, init);
		};
	}, how);
}

/** Keeps every order of the rows the page shows, from the next page load on. */
async function watchOrder(page: Page) {
	await page.addInitScript(() => {
		const orders: string[] = [];
		Object.assign(window, { e2eOrders: orders });
		new MutationObserver(() => {
			const links = document.querySelectorAll('[data-testid="partner-records"] li a');
			const order = [...links].map((link) => link.getAttribute('href')).join(' ');
			if (order && order !== orders.at(-1)) orders.push(order);
		}).observe(document, { childList: true, subtree: true });
	});
}
const orders = (page: Page) =>
	page.evaluate(() => (window as unknown as { e2eOrders: string[] }).e2eOrders);

test.beforeEach(async ({ page }) => {
	await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
	await seedPartners(page);
	await watchOrder(page);
});

test('the order is right from the start, and stays when the page is known to be yours', async ({
	page
}) => {
	await ownPlayer(page, 'waits');
	await page.goto(MINE);
	await expect(section(page).getByRole('listitem').first()).toBeVisible();
	const link = best(page).getByRole('link', { name: /^Kit Ashdown/ });
	await expect(link).toBeVisible();
	await link.focus();

	await page.evaluate(() => dispatchEvent(new Event('e2e-release')));
	// The trail starts at Home once the page is known to be yours.
	await expect(
		page.getByRole('navigation', { name: 'Breadcrumb' }).getByRole('link', { name: 'Home' })
	).toBeVisible();
	await expect(link).toBeFocused();
	expect(await orders(page)).toHaveLength(1);
});

test('the results show when the read of your player fails', async ({ page }) => {
	await ownPlayer(page, 'fails');
	await page.goto(MINE);
	await expect(section(page).getByRole('listitem').first()).toBeVisible();
	await expect(best(page)).toHaveText([/Idris Coldwell/, /Kit Ashdown/, /Oren Quill/]);
	await expect(best(page).first()).toContainText('4.8 more points in every 100 than predicted');
	await expect(section(page).getByRole('button', { name: /^Pilot rating/ })).toHaveCount(1);
	await expect(section(page).getByText(/^This compares the points your team won/)).toBeVisible();
	expect(await orders(page)).toHaveLength(1);
});
