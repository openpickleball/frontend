import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { buildCode } from '../src/lib/domain/codes';
import { MOCK_PASSWORD, PLAYERS, VERIFIED_EMAIL } from '../src/lib/mocks/fixtures';
import { blockSimpleHome, emailsLoaded, signIn } from './helpers';

// Every merged Simple page scrolls 0px sideways at 200% browser text (frontend#764), on a 320px
// and a 390px phone and on a 1280px desktop. Settings and a held match's page are standard pages in
// the Simple layout, on a Simple task's path (Simple Home's "Check the score" can open a held
// match), so they are checked too. The Simple record form (`/record`) is not here:
// `simple-record-match.spec.ts` checks each of its steps at the same widths and text size, in both
// themes. Made-up fixture players and matches only.

const oren = PLAYERS.find((p) => p.key === 'oren')!;
const WIDTHS = [320, 390, 1280];

const h1 = (page: Page, name: string) => page.getByRole('heading', { level: 1, name, exact: true });

// `open` gets to the page, when a step is needed after the address; `ready` waits until all of
// its rows are drawn, so nothing that arrives later is left out of the measure.
const PAGES: {
	name?: string;
	path: string;
	open?: (page: Page) => Promise<void>;
	ready: (page: Page) => Promise<unknown>;
}[] = [
	{
		path: '/',
		ready: (page) => expect(page.getByText('Your doubles rating', { exact: true })).toBeVisible()
	},
	{
		name: "Simple Home that didn't load",
		path: '/',
		open: async (page) => {
			await blockSimpleHome(page);
			await page.reload();
		},
		ready: (page) => expect(page.getByText("We can't load your Home right now.")).toBeVisible()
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
		// The device push row comes after the browser is asked, and the Emails rows after the
		// player is read.
		ready: async (page) => {
			await expect(page.getByRole('switch', { name: 'Simple view' })).toBeChecked();
			await expect(
				page.getByRole('switch', { name: 'Allow notifications on this device' })
			).toBeVisible();
			await emailsLoaded(page);
		}
	},
	{
		name: 'the check a score done ending',
		path: `/matches/${buildCode('match', '7QK2H9WD3NF')}`,
		open: async (page) => {
			await expect(h1(page, 'Is this score right?')).toBeVisible();
			await page.getByRole('button', { name: 'Yes, the score is right', exact: true }).click();
		},
		ready: (page) => expect(h1(page, 'Thank you. The score is confirmed.')).toBeVisible()
	},
	{
		name: 'a Simple player page for an unknown code',
		path: `/players/${buildCode('player', 'ZZZZZZZ')}`,
		ready: (page) => expect(h1(page, "We couldn't find this page")).toBeVisible()
	},
	{
		name: 'Find a player with nobody found',
		path: '/players?q=zzqxv',
		ready: (page) =>
			expect(
				page.getByText('No players found. Check the spelling, or search by OPEN Code.')
			).toBeVisible()
	},
	{
		path: `/matches/${buildCode('match', 'H2ZA6TQN4CJ')}`,
		ready: (page) => expect(page.getByRole('heading', { level: 2, name: 'On hold' })).toBeVisible()
	}
];

for (const one of PAGES) {
	test(`${one.name ?? one.path} in Simple view scrolls 0px sideways at 200% text`, async ({
		page
	}) => {
		await page.addInitScript(() => localStorage.setItem('simple-view', 'on'));
		await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
		await page.goto(one.path);
		await one.open?.(page);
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
