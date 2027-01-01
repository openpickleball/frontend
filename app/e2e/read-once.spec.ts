import type { Locator, Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { GRANTED_CLUB, MOCK_PASSWORD, PLAYERS, VERIFIED_EMAIL } from '../src/lib/mocks/fixtures';
import { setClubs } from './club-members';
import { signIn } from './helpers';

// Each read of a page goes out once per load (frontend#655, frontend#864). Runs against
// PUBLIC_API_MOCK=all, signed in as Tamsin Vale (player@example.com).

const tamsin = PLAYERS.find((p) => p.key === 'tamsin')!;
const oren = PLAYERS.find((p) => p.key === 'oren')!;
const player = `/api/v1/players/${oren.code}`;

/** How often each player read is sent, by path, from this call on. */
function recordReads(page: Page): Record<string, number> {
	const reads: Record<string, number> = {};
	page.on('request', (request) => {
		const { pathname } = new URL(request.url());
		if (request.method() !== 'GET' || !pathname.startsWith('/api/v1/players/')) return;
		reads[pathname] = (reads[pathname] ?? 0) + 1;
	});
	return reads;
}

test.beforeEach(async ({ page }) => {
	await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
	await expect(page.getByTestId('ratings')).toBeVisible();
});

test('Insights sends each read once', async ({ page }) => {
	const reads = recordReads(page);
	await page.goto(`/players/${oren.code}/insights`);
	await expect(page.getByTestId('player-rating-history')).toBeVisible();
	await expect(page.getByRole('region', { name: 'Stats' })).toBeVisible();
	expect(reads).toEqual({
		[player]: 1,
		[`${player}/ratings`]: 1,
		[`${player}/rating-history`]: 1,
		[`${player}/peak-ratings`]: 1,
		[`${player}/stats`]: 1,
		[`${player}/stats/partners`]: 1
	});
});

test('Partners sends each read once', async ({ page }) => {
	const reads = recordReads(page);
	await page.goto(`/players/${oren.code}/insights/partners`);
	await expect(page.getByTestId('partner-records')).toBeVisible();
	expect(reads).toEqual({
		[player]: 1,
		[`${player}/stats/partners`]: 1
	});
});

test('Compare sends each read once', async ({ page }) => {
	const reads = recordReads(page);
	await page.goto(`/players/${oren.code}/compare`);
	await expect(page.getByTestId('your-record')).toBeVisible();
	expect(reads).toEqual({
		[player]: 1,
		[`${player}/stats/partners`]: 1,
		[`/api/v1/players/${tamsin.code}/stats/head-to-head/${oren.code}`]: 1
	});
});

/** Every read of the API, with its query, from this call on. */
function recordAll(page: Page): string[] {
	const reads: string[] = [];
	page.on('request', (request) => {
		const { pathname, search } = new URL(request.url());
		if (request.method() === 'GET' && /^\/(api|_allauth)\//.test(pathname))
			reads.push(pathname + search);
	});
	return reads;
}

const MY_PLAYER = '/api/v1/me/player';
const AUTHENTICATORS = '/_allauth/browser/v1/account/authenticators';
const own = `/players/${tamsin.code}`;

// A recap's answer: its figures, or what it still needs. So no test here depends on the clock.
const recapShown = (page: Page) =>
	page.getByTestId('recap-figures').or(page.getByTestId('chart-unlock'));

// The page, its address, and something that shows once it is ready.
const opened: [string, string, (page: Page) => Locator][] = [
	['Home', '/', (page) => page.getByRole('region', { name: 'Your clubs' })],
	['Simple Home', '/', (page) => page.getByText('Your club', { exact: true })],
	['Players', '/players', (page) => page.getByRole('heading', { name: /rankings/i })],
	[
		'Players by place',
		'/players?by=place',
		(page) => page.getByRole('combobox', { name: 'Look in' })
	],
	['Matches', `${own}/matches`, (page) => page.getByRole('heading', { name: 'Your matches' })],
	['Insights', `${own}/insights`, (page) => page.getByTestId('player-rating-history')],
	[
		'Rating history',
		`${own}/insights/history`,
		(page) => page.getByRole('heading', { name: 'All changes' })
	],
	['Partners', `${own}/insights/partners`, (page) => page.getByTestId('partner-records')],
	['Season recap', `${own}/insights/recap`, recapShown],
	['Month recap', `${own}/insights/recap/month`, recapShown],
	['Event recap', `${own}/insights/recap/events/E-SEED-0001`, recapShown],
	['the preview of your profile', own, (page) => page.getByTestId('own-profile-note')],
	['another player', `/players/${oren.code}`, (page) => page.getByTestId('ratings')],
	['Compare', `/players/${oren.code}/compare`, (page) => page.getByTestId('your-record')],
	[
		'A club',
		`/clubs/${GRANTED_CLUB}`,
		(page) => page.getByRole('list', { name: 'Matches at this club' })
	],
	['Notifications', '/notifications', (page) => page.getByTestId('needs-you-row')],
	['Settings', '/settings', (page) => page.getByRole('switch', { name: /recorded/i })],
	['Profile visibility', '/profile/privacy', (page) => page.getByTestId('settings')],
	['Profile details', '/profile/details', (page) => page.locator('#profile-city')],
	['Two-factor', '/profile/two-factor', (page) => page.locator('#totp-code')],
	['Passkeys', '/profile/passkeys', (page) => page.getByRole('heading', { name: 'Your passkeys' })]
];

for (const [name, address, ready] of opened) {
	test(`${name} sends no read twice as it opens`, async ({ page }) => {
		if (name.endsWith('Home')) await setClubs(page, [GRANTED_CLUB]);
		if (name === 'Simple Home') {
			await page.evaluate(() => localStorage.setItem('simple-view', 'on'));
		}
		const reads = recordAll(page);
		await page.goto(address);
		await expect(ready(page).first()).toBeVisible();
		// Every page reads both for the nav, and a second read would follow them.
		await expect.poll(() => reads).toContain(MY_PLAYER);
		await expect.poll(() => reads).toContain(AUTHENTICATORS);
		await page.waitForLoadState('networkidle');
		if (ready === recapShown) {
			expect(reads.filter((read) => read.includes('/me/insights/recap'))).toHaveLength(1);
		}
		expect(reads.filter((read, index) => reads.indexOf(read) !== index)).toEqual([]);
		if (name.endsWith('Home')) {
			expect(reads.filter((read) => read.endsWith('/me/clubs'))).toHaveLength(1);
		}
		if (name === 'Insights') {
			expect(reads.filter((read) => read.includes('/group-standing'))).toHaveLength(1);
		}
		if (name === 'Matches') expect(reads.filter((read) => read.includes('/ratings'))).toEqual([]);
	});
}

test('Matches reads the list no later than the profile, before it has answered', async ({
	page
}) => {
	// The requests and the answers, in order, as the page's own code sees them.
	await page.addInitScript(() => {
		const real = window.fetch;
		const log: string[] = [];
		Object.assign(window, { madeUpLog: log });
		window.fetch = async (input, init) => {
			const url = new URL(input instanceof Request ? input.url : input, location.href);
			log.push(`ask ${url.pathname}${url.search}`);
			const answer = await real(input, init);
			log.push(`got ${url.pathname}${url.search}`);
			return answer;
		};
	});
	await page.goto(`${own}/matches`);
	await expect(page.getByTestId('range')).toBeVisible();
	const log = await page.evaluate(() => (window as unknown as { madeUpLog: string[] }).madeUpLog);
	const at = (line: string) => log.findIndex((one) => one.startsWith(line));
	const list = at('ask /api/v1/me/matches?limit');
	expect(list).toBeGreaterThan(-1);
	expect(list).toBeLessThan(at(`ask ${own.replace('/players', '/api/v1/players')}`));
});

test('Matches on Needs you shares the read of the bell', async ({ page }) => {
	const reads = recordAll(page);
	await page.goto(`${own}/matches?show=needs-you`);
	await expect(page.getByTestId('range')).toBeVisible();
	await page.waitForLoadState('networkidle');
	expect(reads.filter((read) => read.startsWith('/api/v1/me/matches'))).toHaveLength(1);
});
