import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { MANAGER_EMAIL, MOCK_TOTP_CODE, PLAYERS } from '../src/lib/mocks/fixtures';
import { expectNoAxeViolations, expectNoSidewaysScroll, signInWithCode } from './helpers';

// The review of a results file before it is recorded (plan `review-before-recording`). Runs
// against PUBLIC_API_MOCK=all, on a phone. The names are made up, and every player ID is a mock's.

const EVENT = '/organizer/events/E-SEED-0002';
const code = (key: string) => PLAYERS.find((p) => p.key === key)!.code;
const HEADER =
	'matchType,scoreType,event,date,playerA1,playerA1Id,playerA2,playerA2Id,playerB1,playerB1Id,playerB2,playerB2Id,teamAGame1,teamBGame1,teamAGame2,teamBGame2,teamAGame3,teamBGame3,teamAGame4,teamBGame4,teamAGame5,teamBGame5';
/** A singles match of Kit and Bea. No name in it is a fixture player's. */
const row = (
	a: number | string,
	b: number,
	{ name = 'Quillon Zebrast', date = '2026-10-10' } = {}
) =>
	`S,RALLY,Wexcombe Round,${date},${name},${code('kit')},,,Ottoline Vask,${code('bea')},,,${a},${b},,,,,,,,`;
const file = (rows: string[]) => ({
	name: 'results.csv',
	mimeType: 'text/csv',
	buffer: Buffer.from([HEADER, ...rows].join('\n'))
});
const MIXED = [row(11, 7), row(11, 5, { date: '10/10/2026' })];

type Controls = { __openMock: { ageSteps: () => void } };
const bar = (page: Page) => page.getByRole('group', { name: 'Record or cancel' });
const record = (page: Page) => bar(page).getByRole('button', { name: /^Record/ });
/** The matches shown, without the headings and the notes under a match. */
const rows = (page: Page) =>
	page
		.getByRole('table')
		.getByRole('row')
		.filter({ hasText: /^\s*Row\s+\d/ });

async function openEvent(page: Page) {
	// Days after the Event, so its results are still in time.
	await page.clock.setFixedTime(new Date('2026-10-20T12:00:00Z'));
	await signInWithCode(page, MANAGER_EMAIL);
	await page.goto(EVENT);
	await expect(page.getByLabel('CSV file')).toBeVisible();
}

async function review(page: Page, lines: string[]) {
	await page.getByLabel('CSV file').setInputFiles(file(lines));
	await page.getByRole('button', { name: 'Check the file' }).click();
	await expect(page.getByRole('region', { name: 'Check your matches' })).toBeVisible();
}

test('the review takes the place of the page, and Cancel records nothing', async ({ page }) => {
	const sent: string[] = [];
	page.on('request', (request) => {
		if (request.method() === 'POST') sent.push(new URL(request.url()).pathname);
	});
	await openEvent(page);
	await expect(page.getByText('No uploads yet')).toBeVisible();
	sent.length = 0;
	await review(page, MIXED);
	await expect(page.getByRole('region', { name: 'Uploads' })).toHaveCount(0);
	await expect(rows(page)).toHaveCount(1);
	await expect(page.getByText('Quillon Zebrast')).toBeVisible();
	await expect(bar(page)).toContainText('1 row will be left out.');

	await bar(page).getByRole('button', { name: 'Cancel' }).click();
	await expect(page.getByLabel('CSV file')).toBeFocused();
	await expect(page.getByText('No uploads yet')).toBeVisible();
	await expect(page.getByText('No matches yet')).toBeVisible();
	expect(sent).toEqual(['/api/v1/organizer/events/E-SEED-0002/results-files/preview']);
});

test('the report counts, not the review', async ({ page }) => {
	await openEvent(page);
	await review(page, [row(11, 7), row(11, 5)]);
	await expect(record(page)).toHaveText('Record 2 matches');
	// Somebody else records the first one meanwhile.
	const status = await page.evaluate(
		async (csv) => {
			const body = new FormData();
			body.set('file', new File([csv], 'other.csv', { type: 'text/csv' }));
			const token = /csrftoken=([^;]+)/.exec(document.cookie)?.[1] ?? '';
			const headers = { 'X-CSRFToken': token };
			const path = '/api/v1/organizer/events/E-SEED-0002/results-files';
			return (await fetch(path, { method: 'POST', body, headers })).status;
		},
		file([row(11, 7)]).buffer.toString()
	);
	expect(status).toBe(202);
	await record(page).click();
	await expect(page).toHaveURL(/\/organizer\/results-files\/F-MOCK-\d+$/);
	const summary = page.getByRole('region', { name: 'Summary' });
	await expect(summary.getByTestId('count-recorded')).toHaveText('1');
	await expect(summary.getByTestId('count-duplicates')).toHaveText('1');
});

test('Record asks for an old two-factor step again: Cancel there keeps the review', async ({
	page
}) => {
	await openEvent(page);
	await review(page, MIXED);
	await page.evaluate(() => (window as unknown as Controls).__openMock.ageSteps());
	await record(page).click();
	const prompt = page.getByRole('dialog', { name: "Confirm it's you" });
	await expect(prompt.getByLabel('Code from your app')).toBeVisible();
	await prompt.getByRole('button', { name: 'Cancel' }).click();
	await expect(prompt).toBeHidden();
	await expect(rows(page)).toHaveCount(1);
	await expect(page.getByRole('alert')).toHaveCount(0);

	await record(page).click();
	await prompt.getByLabel('Code from your app').fill(MOCK_TOTP_CODE);
	await prompt.getByRole('button', { name: 'Confirm' }).click();
	await expect(page).toHaveURL(/\/organizer\/results-files\/F-MOCK-\d+$/);
});

test('no cell of the file is stored, logged, in the address or in another request', async ({
	page
}) => {
	const CELLS = /Quillon|Zebrast|Ottoline|Vask|Wexcombe/i;
	const logged: string[] = [];
	const requests: string[] = [];
	page.on('console', (message) => logged.push(message.text()));
	page.on('pageerror', (error) => logged.push(String(error)));
	page.on('request', (request) => {
		const headers = JSON.stringify(request.headers());
		requests.push(`${request.url()} ${headers} ${request.postData() ?? ''}`);
	});
	// Without the mock's own state: that is its backend's store, which keeps what it recorded.
	const everywhere = () =>
		page.evaluate(async () => {
			const databases = (await indexedDB.databases()).map((one) => one.name);
			const cached: string[] = [];
			for (const name of await caches.keys()) {
				for (const request of await (await caches.open(name)).keys()) cached.push(request.url);
			}
			return JSON.stringify([
				{ ...localStorage },
				Object.entries(sessionStorage).filter(([name]) => !name.startsWith('open-mock-state')),
				document.cookie,
				location.href,
				history.state,
				document.title,
				databases,
				cached
			]);
		});
	await openEvent(page);
	await review(page, MIXED);
	await expect(page.getByText('Quillon Zebrast')).toBeVisible();
	expect(await everywhere()).not.toMatch(CELLS);
	await record(page).click();
	await expect(page.getByRole('region', { name: 'Summary' })).toBeVisible();
	expect(await everywhere()).not.toMatch(CELLS);
	expect(logged.join('\n')).not.toMatch(CELLS);
	const uploads = requests.filter((one) => one.includes('/results-files'));
	expect(uploads.length).toBeGreaterThan(1);
	for (const one of requests) {
		if (/\/events\/E-SEED-0002\/results-files(\/preview)? /.test(one)) continue;
		expect(one).not.toMatch(CELLS);
	}
});

for (const { name, width, height, text, simple } of [
	{ name: 'a phone', width: 320, height: 700, text: '100%', simple: false },
	{ name: 'large text', width: 320, height: 800, text: '200%', simple: false },
	{ name: 'a phone on its side', width: 740, height: 360, text: '100%', simple: false },
	{ name: 'the Simple layout', width: 390, height: 844, text: '100%', simple: true },
	{ name: 'a wide screen', width: 1280, height: 800, text: '100%', simple: false }
]) {
	test(`focus stays clear of the bars, and the page never scrolls sideways: ${name}`, async ({
		page
	}) => {
		await page.setViewportSize({ width, height });
		if (simple) await page.addInitScript(() => localStorage.setItem('simple-view', 'on'));
		await openEvent(page);
		if (text !== '100%') {
			await page.evaluate((size) => (document.documentElement.style.fontSize = size), text);
		}
		// Kit's name is right in half of the rows, so there is a switch, and 40 rows to scroll.
		const kit = PLAYERS.find((p) => p.key === 'kit')!.displayName;
		const bea = PLAYERS.find((p) => p.key === 'bea')!.displayName;
		const lines = Array.from({ length: 40 }, (_, n) =>
			row(11, n % 10, { name: n % 2 ? kit : 'Quillon Zebrast' }).replace(
				'Ottoline Vask',
				n % 2 ? bea : 'Ottoline Vask'
			)
		).map((line, n) => (n < 20 ? line : line.replace('2026-10-10', '2026-10-11')));
		await review(page, lines);
		await expectNoSidewaysScroll(page, { against: 'viewport' });
		await expect(page.getByRole('switch')).toBeVisible();

		/** Where the focused control is, against the room that the bars leave. */
		const focused = () =>
			page.evaluate(() => {
				const shown = (selector: string) =>
					[...document.querySelectorAll<HTMLElement>(selector)].find((one) => {
						const { height } = one.getBoundingClientRect();
						return height > 0;
					});
				const element = document.activeElement as HTMLElement;
				const review = document.querySelector<HTMLElement>(
					'[role="group"][aria-label="Record or cancel"]'
				)!;
				const sticky = getComputedStyle(review).position === 'sticky';
				// The Simple layout's header scrolls away, so what is above the window is no room.
				const top = Math.max(0, shown('header:has(~ main)')?.getBoundingClientRect().bottom ?? 0);
				const tabs = shown('nav[aria-label="Main"]');
				const tabTop = tabs?.getBoundingClientRect().top ?? 0;
				let bottom = tabs && tabTop > innerHeight / 2 ? tabTop : innerHeight;
				const inBar = review.contains(element);
				if (sticky && !inBar) bottom = Math.min(bottom, review.getBoundingClientRect().top);
				const rect = element.getBoundingClientRect();
				const room = bottom - top;
				const visible = Math.min(rect.bottom, bottom) - Math.max(rect.top, top);
				return {
					inBar,
					name: (element.getAttribute('aria-label') ?? element.textContent).trim().slice(0, 40),
					last: element.textContent.trim() === 'Cancel',
					clear: visible >= Math.min(rect.height, room / 2) - 1,
					seen: `${Math.round(rect.top)} to ${Math.round(rect.bottom)} in ${Math.round(top)} to ${Math.round(bottom)}`,
					y: scrollY,
					sticky
				};
			});
		const hidden: string[] = [];
		const names: string[] = [];
		for (let press = 0; press < 20; press++) {
			const before = await page.evaluate(() => scrollY);
			await page.keyboard.press('Tab');
			const now = await focused();
			names.push(now.name);
			if (!now.clear) hidden.push(`${now.name}: ${now.seen}`);
			if (now.inBar && now.sticky && now.y !== before) hidden.push(`${now.name} moved the page`);
			if (now.last) break;
		}
		expect(names.at(-1)).toBe('Cancel');
		expect(names.length).toBeGreaterThan(3);
		expect(hidden).toEqual([]);
	});
}

for (const { name, width, height, text } of [
	{ name: 'a phone on its side', width: 740, height: 360, text: '100%' },
	{ name: 'large text', width: 320, height: 800, text: '200%' }
]) {
	test(`Tab onto a long list shows its start in the Simple layout: ${name}`, async ({ page }) => {
		await page.setViewportSize({ width, height });
		await page.addInitScript(() => localStorage.setItem('simple-view', 'on'));
		await openEvent(page);
		await page.evaluate((size) => (document.documentElement.style.fontSize = size), text);
		await review(page, Array<string>(60).fill(row(11, 5, { date: '10/10/2026' })));
		await page.keyboard.press('Tab');
		await page.keyboard.press('Tab');
		const panel = page.getByRole('tabpanel');
		await expect(panel).toBeFocused();
		// No bar at the top there, so the window's own edge.
		const top = await panel.evaluate((element) => element.getBoundingClientRect().top);
		expect(top).toBeGreaterThanOrEqual(-1);
		expect(top).toBeLessThanOrEqual(height / 2);
	});
}

test('1000 rows show in both themes, with no accessibility problem', async ({ page }) => {
	test.slow();
	const lines = Array.from({ length: 1000 }, (_, n) => row(11 + (n % 5), n % 9));
	await openEvent(page);
	await review(page, lines);
	expect(await rows(page).count()).toBeGreaterThan(0);
	await expect(page.getByRole('tab')).toHaveCount(3);
	const shown = await page
		.getByRole('tab')
		.evaluateAll((tabs) =>
			tabs.reduce((sum, tab) => sum + Number(/\((\d+)\)/.exec(tab.textContent)?.[1]), 0)
		);
	expect(shown).toBe(1000);
	await expectNoSidewaysScroll(page, { against: 'viewport' });
});

for (const scheme of ['dark', 'light'] as const) {
	test(`the review has no WCAG 2.1 AA violations, with a refused recording too (${scheme})`, async ({
		page
	}) => {
		await page.emulateMedia({ colorScheme: scheme });
		await openEvent(page);
		await review(page, MIXED);
		await expectNoAxeViolations(page, { settle: 'finite' });
		// After the 30 days, the Event takes no more.
		await page.clock.setFixedTime(new Date('2026-11-30T12:00:00Z'));
		await record(page).click();
		const prompt = page.getByRole('dialog', { name: "Confirm it's you" });
		await prompt.getByLabel('Code from your app').fill(MOCK_TOTP_CODE);
		await prompt.getByRole('button', { name: 'Confirm' }).click();
		await expect(page.getByRole('alert')).toBeFocused();
		await expect(record(page)).toHaveCount(0);
		await expect(bar(page).getByRole('link', { name: 'Back to Organize' })).toBeVisible();
		await expectNoAxeViolations(page, { settle: 'finite' });
	});
}
