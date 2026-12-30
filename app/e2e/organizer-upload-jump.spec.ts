import type { Locator, Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { MANAGER_EMAIL, ORGANIZER_EMAIL, PLAYERS } from '../src/lib/mocks/fixtures';
import { signInWithCode } from './helpers';
import { DURING, FILE, LEAGUE, UPLOAD, seedUpload, uploadedMatch } from './uploads';

// The ways to an Event's upload form, which is below its matches, and the form's place on the
// screen while the matches load above it (plan `organizer-work-first`, criteria 10 to 12). Runs
// against PUBLIC_API_MOCK=all, on a phone, with made-up matches.

const FORM = `${LEAGUE}#upload-results`;
const HEADER =
	'matchType,scoreType,event,date,playerA1,playerA1Id,playerA2,playerA2Id,playerB1,playerB1Id,playerB2,playerB2Id,teamAGame1,teamBGame1,teamAGame2,teamBGame2,teamAGame3,teamBGame3,teamAGame4,teamBGame4,teamAGame5,teamBGame5';
const code = (key: string) => PLAYERS.find((p) => p.key === key)!.code;
const CSV = {
	name: 'results.csv',
	mimeType: 'text/csv',
	buffer: Buffer.from(
		`${HEADER}\nS,RALLY,,2026-11-20,Pat Example,${code('kit')},,,Mo Example,${code('bea')},,,11,7,,,,,,,,`
	)
};

const form = (page: Page) => page.getByRole('region', { name: 'Upload results' });
const matches = (page: Page) => page.getByRole('region', { name: 'Matches', exact: true });
const rows = (page: Page) => matches(page).getByRole('list').getByRole('link');
const fileField = (page: Page) => page.getByLabel('CSV file');

type Gate = { holdMatches?: boolean; letMatchesLoad?: () => void };

/** Signs in, with 20 matches in the league. */
async function signInWithMatches(page: Page, { email = MANAGER_EMAIL, clock = true } = {}) {
	if (clock) await page.clock.setFixedTime(DURING);
	await page.goto('/account/login');
	if (email === ORGANIZER_EMAIL) {
		await page.waitForFunction(() => '__openMock' in window);
		await page.evaluate(
			(admin) =>
				(
					window as unknown as { __openMock: { turnOnTwoFactor: (email: string) => void } }
				).__openMock.turnOnTwoFactor(admin),
			email
		);
	}
	await signInWithCode(page, email, { open: false });
	await seedUpload(page, {
		matches: Array.from({ length: 20 }, (_, n) => ({ code: uploadedMatch(n + 1) })),
		failed: 1
	});
}

/** From here on, each page load holds the answer about the Event's matches back. */
async function holdMatches(page: Page) {
	await page.addInitScript(() => {
		const gate = window as unknown as Gate;
		gate.holdMatches = true;
		const send = window.fetch;
		window.fetch = async (...args) => {
			const answer = await send(...args);
			const url = args[0] instanceof Request ? args[0].url : String(args[0]);
			if (gate.holdMatches && /\/events\/[^/]+\/matches(\?|$)/.test(url)) {
				await new Promise<void>((resolve) => (gate.letMatchesLoad = resolve));
			}
			return answer;
		};
	});
}
async function letMatchesLoad(page: Page) {
	await page.waitForFunction(() => !!(window as unknown as Gate).letMatchesLoad);
	await page.evaluate(() => (window as unknown as Gate).letMatchesLoad!());
}

/**
 * Where an element's top is on the screen, once the page has stopped moving: the same in 3 frames.
 * `keepPlace` moves the page in a frame, so a reading before the browser has worked one out is a
 * place that nobody ever sees. The first call of a new `IntersectionObserver` comes only after such
 * a frame. `requestAnimationFrame` can't tell: Playwright's clock replaces it with a timer.
 */
const topOf = (page: Page, selector: string) =>
	page.evaluate(async (selector) => {
		const top = () => document.querySelector(selector)!.getBoundingClientRect().top;
		let last = top();
		for (let same = 0; same < 3;) {
			await new Promise<void>((resolve) => {
				const frame = new IntersectionObserver(() => {
					frame.disconnect();
					resolve();
				});
				frame.observe(document.documentElement);
			});
			same = top() === last ? same + 1 : 0;
			last = top();
		}
		return last;
	}, selector);
const formTop = (page: Page) => topOf(page, '#upload-results');

/** The form's section has focus, at the top of the room under the top bar. */
async function expectAtForm(page: Page) {
	await expect(form(page)).toBeFocused();
	const bar = await page.evaluate(
		() => document.querySelector('header:has(~ main)')!.getBoundingClientRect().bottom
	);
	const top = await formTop(page);
	expect(top).toBeGreaterThanOrEqual(bar);
	expect(top).toBeLessThanOrEqual(bar + 16);
}

test('Upload results on Organize opens the Event at the form', async ({ page }) => {
	await signInWithMatches(page);
	await page.goto('/organizer');
	await page.getByRole('link', { name: 'Upload results for Larkspur Winter League' }).click();
	await expect(page).toHaveURL(FORM);
	await expect(rows(page)).toHaveCount(20);
	await expectAtForm(page);
});

test('the address opens at the form, and the button goes there, a second time too', async ({
	page
}) => {
	await signInWithMatches(page);
	await page.goto(FORM);
	await expect(rows(page)).toHaveCount(20);
	await expectAtForm(page);

	// The address has the anchor already, so nothing in it changes.
	const button = matches(page).getByRole('link', { name: 'Upload results' });
	await button.click();
	await expectAtForm(page);

	await page.goto(LEAGUE);
	await expect(rows(page)).toHaveCount(20);
	for (let press = 1; press <= 2; press++) {
		await page.evaluate(() => scrollTo(0, 0));
		await button.focus();
		await page.keyboard.press('Enter');
		await expect(page).toHaveURL(FORM);
		await expectAtForm(page);
	}
});

test('"Upload a fixed file" on a report opens the Event at the form', async ({ page }) => {
	await page.clock.setFixedTime(DURING);
	await signInWithCode(page, MANAGER_EMAIL);
	await seedUpload(page, {
		matches: Array.from({ length: 20 }, (_, n) => ({ code: uploadedMatch(n + 1) })),
		failed: 1,
		uploader: MANAGER_EMAIL
	});
	await page.goto(`/organizer/results-files/${FILE}`);
	await page.getByRole('link', { name: 'Upload a fixed file' }).click();
	await expect(page).toHaveURL(FORM);
	await expect(rows(page)).toHaveCount(20);
	await expectAtForm(page);
});

test('"upload the right file" after a void opens the Event at the form', async ({ page }) => {
	await signInWithMatches(page, { email: ORGANIZER_EMAIL });
	await page.goto(UPLOAD);
	await page.getByRole('button', { name: 'Void this upload' }).click();
	await page.getByRole('textbox', { name: 'Reason' }).fill('The wrong file.');
	await page.getByRole('button', { name: 'Void the upload' }).click();
	await page.getByRole('link', { name: 'upload the right file' }).click();
	await expect(page).toHaveURL(FORM);
	await expect(rows(page)).toHaveCount(20);
	await expectAtForm(page);
});

test.describe('Back and Forward to that address stay out of the form', () => {
	const expectNotAtForm = async (page: Page) => {
		await expect(page).toHaveURL(FORM);
		await expect(rows(page)).toHaveCount(20);
		await formTop(page);
		await expect(form(page)).not.toBeFocused();
		await expect(form(page)).not.toBeInViewport();
	};
	// Playwright's clock leaves out how the page was loaded, which is what tells Back here. Nothing
	// in these tests depends on the day.
	test.beforeEach(({ page }) => signInWithMatches(page, { clock: false }));

	test('from a match', async ({ page }) => {
		await page.goto(FORM);
		await expect(rows(page)).toHaveCount(20);
		await expectAtForm(page);
		await rows(page).first().click();
		await expect(page).toHaveURL(/\/matches\/M-/);
		await page.goBack();
		await expectNotAtForm(page);
	});

	test('when Back loads the whole page again', async ({ page }) => {
		await page.goto(FORM);
		await expect(rows(page)).toHaveCount(20);
		await expectAtForm(page);
		// The way back is to the list, not to the form.
		await page.evaluate(() => scrollTo(0, 0));
		await page.goto('/settings');
		await expect(page.getByRole('heading', { level: 1, name: 'Settings' })).toBeVisible();
		await page.goBack();
		await expectNotAtForm(page);
	});

	test('when Forward loads the whole page again', async ({ page }) => {
		await page.goto(FORM);
		await expect(rows(page)).toHaveCount(20);
		await expectAtForm(page);
		await page.evaluate(() => scrollTo(0, 0));
		await page.goBack();
		await expect(page).not.toHaveURL(FORM);
		await page.goForward();
		await expectNotAtForm(page);
	});
});

test.describe('while the matches load above the form', () => {
	test('the form stays where the jump put it', async ({ page }) => {
		await signInWithMatches(page);
		await holdMatches(page);
		await page.goto(FORM);
		await expectAtForm(page);
		const before = await formTop(page);
		await letMatchesLoad(page);
		await expect(rows(page)).toHaveCount(20);
		expect(Math.abs((await formTop(page)) - before)).toBeLessThanOrEqual(1);
	});

	test('what the organizer reads further down in the form stays there', async ({ page }) => {
		await signInWithMatches(page);
		await holdMatches(page);
		await page.goto(FORM);
		await expectAtForm(page);
		await page.evaluate(() => scrollBy(0, 300));
		const before = await formTop(page);
		await letMatchesLoad(page);
		await expect(rows(page)).toHaveCount(20);
		expect(Math.abs((await formTop(page)) - before)).toBeLessThanOrEqual(1);
	});

	test('the file field stays where Cancel put the focus', async ({ page }) => {
		await signInWithMatches(page);
		await holdMatches(page);
		await page.goto(FORM);
		await letMatchesLoad(page);
		await expect(rows(page)).toHaveCount(20);
		await fileField(page).setInputFiles(CSV);
		await page.getByRole('button', { name: 'Check the file' }).click();
		// The review starts where it always did, with 20 matches above the form too.
		const review = page.getByRole('region', { name: 'Check your matches' });
		await expect(review).toBeFocused();
		await expect(matches(page)).toHaveCount(0);
		const bar = await page.evaluate(
			() => document.querySelector('header:has(~ main)')!.getBoundingClientRect().bottom
		);
		const start = await topOf(page, '[data-slot="section"]');
		expect(start).toBeGreaterThanOrEqual(bar);
		expect(start).toBeLessThanOrEqual(bar + 16);

		await page.evaluate(() => delete (window as unknown as Gate).letMatchesLoad);
		await page.getByRole('button', { name: 'Cancel' }).click();
		await expect(fileField(page)).toBeFocused();
		const before = await topOf(page, '#upload-file');
		await letMatchesLoad(page);
		await expect(rows(page)).toHaveCount(20);
		expect(Math.abs((await topOf(page, '#upload-file')) - before)).toBeLessThanOrEqual(1);
		await expect(fileField(page)).toBeInViewport({ ratio: 1 });
	});

	test('an Event with no matches keeps the form in its place too', async ({ page }) => {
		await page.clock.setFixedTime(new Date('2026-10-20T12:00:00Z'));
		await signInWithCode(page, MANAGER_EMAIL);
		await holdMatches(page);
		await page.goto('/organizer/events/E-SEED-0002#upload-results');
		await expectAtForm(page);
		const before = await formTop(page);
		await letMatchesLoad(page);
		await expect(matches(page).getByText('No matches yet')).toBeVisible();
		expect(Math.abs((await formTop(page)) - before)).toBeLessThanOrEqual(1);
	});

	test('an organizer who scrolled back up to the matches stays there', async ({ page }) => {
		await signInWithMatches(page);
		await holdMatches(page);
		await page.goto(FORM);
		await expectAtForm(page);
		await page.evaluate(() => scrollTo(0, 0));
		await formTop(page);
		await letMatchesLoad(page);
		await expect(rows(page)).toHaveCount(20);
		await formTop(page);
		expect(await page.evaluate(() => scrollY)).toBe(0);
	});

	test('an organizer who moved on to the matches stays there', async ({ page }) => {
		await signInWithMatches(page);
		await holdMatches(page);
		await page.goto(FORM);
		await expectAtForm(page);
		await matches(page).getByRole('link', { name: 'Upload results' }).focus();
		await formTop(page);
		const before = await topOf(page, 'main h1');
		await letMatchesLoad(page);
		await expect(rows(page)).toHaveCount(20);
		expect(Math.abs((await topOf(page, 'main h1')) - before)).toBeLessThanOrEqual(1);
	});
});

test('a message above the button that was pressed comes into view with its field', async ({
	page
}) => {
	await page.setViewportSize({ width: 320, height: 720 });
	await signInWithMatches(page);
	await page.goto(LEAGUE);
	await expect(rows(page)).toHaveCount(20);
	const press = page.getByRole('button', { name: 'Check the file' });
	const cap = page.getByLabel('Score cap (optional)');
	const expectInView = async (field: Locator, text: string) => {
		await expect(field).toBeFocused();
		for (const part of [field, page.getByText(text)]) {
			await expect
				.poll(async () => {
					const box = (await part.boundingBox())!;
					const top = (await page.getByRole('banner').boundingBox())!;
					const bottom = (await page.getByRole('navigation', { name: 'Main' }).boundingBox())!;
					return box.y >= top.y + top.height && box.y + box.height <= bottom.y;
				})
				.toBe(true);
		}
	};
	await page.getByText('Win by and score cap', { exact: true }).click();
	await cap.fill('9');
	await press.click();
	await expectInView(fileField(page), 'Choose a CSV file.');

	await fileField(page).setInputFiles(CSV);
	await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
	await press.focus();
	await page.keyboard.press('Enter');
	await expectInView(cap, 'Enter a score cap above the game target, or none.');
});
