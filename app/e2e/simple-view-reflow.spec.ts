import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { buildCode } from '../src/lib/domain/codes';
import { MOCK_PASSWORD, PLAYERS, VERIFIED_EMAIL } from '../src/lib/mocks/fixtures';
import { signIn } from './helpers';

// Every merged Simple page scrolls 0px sideways at 200% browser text (frontend#764), on a 320px
// and a 390px phone and on a 1280px desktop. Settings and a held match's page are standard pages in
// the Simple layout, on a Simple task's path (Simple Home's "Check the score" can open a held
// match), so they are checked too. Made-up fixture players and matches only.

const oren = PLAYERS.find((p) => p.key === 'oren')!;
const WIDTHS = [320, 390, 1280];

const PAGES: { path: string; ready: (page: Page) => Promise<void> }[] = [
	{
		path: '/',
		ready: (page) => expect(page.getByText('Your doubles rating', { exact: true })).toBeVisible()
	},
	{
		path: '/simple-view',
		ready: (page) =>
			expect(page.getByRole('heading', { level: 1, name: 'Simple view is on' })).toBeVisible()
	},
	{
		path: `/matches/${buildCode('match', '7QK2H9WD3NF')}`,
		ready: (page) =>
			expect(page.getByRole('heading', { level: 1, name: 'Is this score right?' })).toBeVisible()
	},
	{
		path: '/players?q=quill',
		ready: (page) =>
			expect(page.getByRole('heading', { level: 2, name: '1 player found' })).toBeVisible()
	},
	{
		path: `/players/${oren.code}`,
		ready: (page) => expect(page.getByText('Doubles rating', { exact: true })).toBeVisible()
	},
	{
		path: '/help',
		ready: (page) => expect(page.getByRole('heading', { level: 1, name: 'Get help' })).toBeVisible()
	},
	{
		path: '/settings',
		ready: (page) => expect(page.getByRole('switch', { name: 'Simple view' })).toBeChecked()
	},
	{
		path: `/matches/${buildCode('match', 'H2ZA6TQN4CJ')}`,
		ready: (page) => expect(page.getByRole('heading', { level: 2, name: 'On hold' })).toBeVisible()
	}
];

for (const one of PAGES) {
	test(`${one.path} in Simple view scrolls 0px sideways at 200% text`, async ({ page }) => {
		await page.addInitScript(() => localStorage.setItem('simple-view', 'on'));
		await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
		await page.goto(one.path);
		await one.ready(page);
		await page.evaluate(() => (document.documentElement.style.fontSize = '200%'));
		for (const width of WIDTHS) {
			await page.setViewportSize({ width, height: 800 });
			await one.ready(page);
			const sideways = await page.evaluate(
				() => document.documentElement.scrollWidth - document.documentElement.clientWidth
			);
			expect(sideways, `${width}px wide`).toBe(0);
		}
	});
}
