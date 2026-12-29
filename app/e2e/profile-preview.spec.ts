import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import {
	MANY_MATCHES_PLAYER,
	MOCK_PASSWORD,
	PLAYERS,
	VERIFIED_EMAIL
} from '../src/lib/mocks/fixtures';
import { isPhone, mainNav, signIn } from './helpers';

// Your profile as other players see it (frontend#467, plans/profile-preview). Runs against
// PUBLIC_API_MOCK=all, signed in as Tamsin Vale (player@example.com). Made-up players.

const byKey = (key: string) => PLAYERS.find((p) => p.key === key)!;
const tamsin = byKey('tamsin');
const oren = byKey('oren');
const MINE = `/players/${tamsin.code}`;
const INSIGHTS = [`${MINE}/insights`, `${MINE}/insights/history`, `${MINE}/insights/partners`];

/**
 * What happens to a call whose path and query match `on`: it waits for `delay`, or until `release`
 * with `hold`, or it fails with `status`. The
 * rules are in sessionStorage, so they hold across a reload and a test can change them.
 */
type Rule = { on: string; hold?: boolean; delay?: number; status?: number; code?: string };
const KEY = 'e2e-rules';

test.beforeEach(async ({ page }) => {
	await page.addInitScript((key) => {
		const real = window.fetch;
		window.fetch = async (input, init) => {
			const url = new URL(input instanceof Request ? input.url : String(input), location.href);
			const rules: Rule[] = JSON.parse(sessionStorage.getItem(key) ?? '[]');
			const rule = rules.find((one) => new RegExp(one.on).test(url.pathname + url.search));
			if (rule?.hold) {
				await new Promise((resolve) => addEventListener('e2e-release', resolve, { once: true }));
			}
			if (rule?.delay) await new Promise((resolve) => setTimeout(resolve, rule.delay));
			if (rule?.status) {
				// Send it all the same, so the page's requests still show what it asked for.
				await real(input, init);
				const body = { code: rule.code ?? 'server_error', message: 'Made up.', errors: [] };
				return Response.json(body, { status: rule.status });
			}
			return real(input, init);
		};
	}, KEY);
	// Home reads the engine version once it shows Tamsin's rating. The tests count the reads of her
	// profile, so they wait until Home has made its own.
	const versionRead = page.waitForResponse(
		(r) => new URL(r.url()).pathname === '/api/v1/status/ratings'
	);
	await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
	await versionRead;
});

const setRules = (page: Page, rules: Rule[]) =>
	page.evaluate(([key, value]) => sessionStorage.setItem(key, value), [KEY, JSON.stringify(rules)]);

/** Let the calls held back by a `hold` rule go on. */
const release = (page: Page) => page.evaluate(() => dispatchEvent(new Event('e2e-release')));

/** The player reads of `code` the page sends from now on, as the path after the code and the query. */
function playerReads(page: Page, code: string): string[] {
	const reads: string[] = [];
	const base = `/api/v1/players/${code}`;
	page.on('request', (request) => {
		const url = new URL(request.url());
		// The app's own call, not the mock's service worker passing it on.
		if (request.serviceWorker() || !url.pathname.startsWith(base)) return;
		reads.push(url.pathname.slice(base.length) + url.search);
	});
	return reads;
}

const previewed = (reads: string[]) =>
	reads.filter((read) => /[?&]view_as=signed_in(&|$)/.test(read));
/** The reads by name, such as `/stats`, each once. */
const names = (reads: string[]) => [...new Set(reads.map((read) => read.split('?')[0]))].sort();

const note = (page: Page) => page.getByTestId('own-profile-note');
const title = (page: Page, name = tamsin.displayName) =>
	page.getByRole('heading', { level: 1, name });
const main = (page: Page) => page.locator('#main');
const trail = (page: Page) => page.getByRole('navigation', { name: 'Breadcrumb' });

/** Change Tamsin's settings in the backend, as another device would. */
async function setPrivacy(page: Page, privacy: Record<string, string>) {
	const status = await page.evaluate(
		async (body) => {
			const token = document.cookie.match(/(?:^|; )csrftoken=([^;]*)/)?.[1] ?? '';
			const answer = await fetch('/api/v1/me/player', {
				method: 'PATCH',
				headers: { 'Content-Type': 'application/json', 'X-CSRFToken': token },
				body: JSON.stringify(body)
			});
			return answer.status;
		},
		{ privacy }
	);
	expect(status).toBe(200);
}

test.describe('what the page asks for', () => {
	test('your own profile is the preview in every read, in any form of your code', async ({
		page
	}) => {
		const loose = tamsin.code.toLowerCase();
		for (const code of [tamsin.code, loose]) {
			const reads = playerReads(page, code);
			await page.goto(`/players/${code}`);
			await expect(title(page)).toBeVisible();
			await expect(note(page)).toBeVisible();
			expect(names(reads)).toEqual(['', '/matches', '/ratings', '/stats']);
			expect(previewed(reads)).toEqual(reads);
		}
	});

	test('Show more stays in the preview', async ({ page }) => {
		// Every match of hers is confirmed, so others see all 25.
		await page.context().clearCookies();
		await page.evaluate(() => window.__openMock!.reset());
		await signIn(page, MANY_MATCHES_PLAYER.accountEmail, MOCK_PASSWORD);
		const reads = playerReads(page, MANY_MATCHES_PLAYER.code);
		await page.goto(`/players/${MANY_MATCHES_PLAYER.code}`);
		const feed = page.getByTestId('player-matches');
		await expect(feed.getByTestId('feed-row')).toHaveCount(20);
		await feed.getByRole('button', { name: 'Show more' }).click();
		await expect(feed.getByTestId('feed-row')).toHaveCount(25);
		expect(reads.filter((read) => read.startsWith('/matches'))).toHaveLength(2);
		expect(previewed(reads)).toEqual(reads);
	});

	test('your Insights pages are the preview with ?preview=1 only, and Home never is', async ({
		page
	}) => {
		const reads = playerReads(page, tamsin.code);
		const expected = [
			['', '/peak-ratings', '/rating-history', '/ratings', '/stats', '/stats/partners'],
			['', '/rating-history'],
			['', '/stats/partners']
		];
		// Results against your rating (frontend#798) is on your own Insights only, never the preview.
		const own = [[...expected[0], '/stats/performance'], expected[1], expected[2]];
		// So are your highlights (frontend#799) and your match map (frontend#920), whose addresses name
		// no player.
		const highlights: string[] = [];
		const maps: string[] = [];
		page.on('request', (request) => {
			if (request.url().includes('/me/insights/highlights')) highlights.push(request.url());
			if (request.url().includes('/me/insights/match-map')) maps.push(request.url());
		});
		for (const [index, path] of INSIGHTS.entries()) {
			reads.length = 0;
			await page.goto(`${path}?preview=1`);
			await expect(title(page)).toBeVisible();
			await expect(note(page)).toBeVisible();
			await expect(note(page)).not.toContainText('Compare with you');
			expect(names(reads)).toEqual(expected[index]);
			expect(previewed(reads)).toEqual(reads);
			expect(highlights).toEqual([]);
			expect(maps).toEqual([]);

			for (const search of ['', '?preview=0']) {
				reads.length = 0;
				await page.goto(path + search);
				await expect(title(page)).toBeVisible();
				await expect(note(page)).toHaveCount(0);
				// It loads apart from the profile, so its read can come later.
				await expect.poll(() => names(reads)).toEqual(own[index]);
				expect(previewed(reads)).toEqual([]);
				await expect.poll(() => highlights.length).toBe(index === 0 ? 1 : 0);
				highlights.length = 0;
				await expect.poll(() => maps.length).toBe(index === 0 ? 1 : 0);
				maps.length = 0;
			}
		}
		reads.length = 0;
		await page.goto('/');
		await expect(title(page)).toBeVisible();
		await expect(note(page)).toHaveCount(0);
		// Home lists your matches from your own list, not from this one.
		expect(names(reads)).toEqual(['', '/ratings', '/stats']);
		expect(previewed(reads)).toEqual([]);
	});

	test("?preview=1 does nothing on another player's pages, and their links drop it", async ({
		page
	}) => {
		const reads = playerReads(page, oren.code);
		for (const path of ['', '/insights', '/insights/history', '/insights/partners']) {
			await page.goto(`/players/${oren.code}${path}?preview=1`);
			await expect(title(page, oren.displayName)).toBeVisible();
			await expect(note(page)).toHaveCount(0);
			await expect(main(page).locator('a[href*="preview"]')).toHaveCount(0);
		}
		expect(reads.length).toBeGreaterThan(0);
		expect(previewed(reads)).toEqual([]);
	});
});

test.describe('?preview=1 in the address', () => {
	const picker = (page: Page) => page.getByTestId('format-picker');

	/** Count the address changes from now on that stay on the page, and the history entries. */
	async function watchHistory(page: Page) {
		await page.evaluate(() => {
			const seen = { push: 0, replace: 0 };
			(window as unknown as { seen: typeof seen }).seen = seen;
			const { pushState, replaceState } = history;
			history.pushState = function (...args) {
				seen.push++;
				pushState.apply(history, args);
			};
			history.replaceState = function (...args) {
				// The router also saves its state on the same address.
				if (new URL(String(args[2] ?? ''), location.href).href !== location.href) seen.replace++;
				replaceState.apply(history, args);
			};
		});
	}
	const seen = (page: Page) =>
		page.evaluate(() => (window as unknown as { seen: { push: number; replace: number } }).seen);

	for (const path of ['/insights', '/insights/history']) {
		const theirs = `/players/${oren.code}${path}`;
		const yours = `${MINE}${path}`;

		for (const [search, left] of [
			['?preview=1', ''],
			['?format=singles&preview=1', '?format=singles']
		]) {
			test(`goes from another player's page, and the format stays (${path}${search})`, async ({
				page
			}) => {
				await page.goto('/players');
				const entries = await page.evaluate(() => history.length);
				await page.goto(theirs + search);
				await expect(title(page, oren.displayName)).toBeVisible();
				await expect(page).toHaveURL(theirs + left);
				// The one entry is the visit itself.
				expect(await page.evaluate(() => history.length)).toBe(entries + 1);

				// Then a pick replaces the address once, without it.
				await watchHistory(page);
				const [pick, query] = left ? ['Doubles', ''] : ['Singles', '?format=singles'];
				await picker(page).getByRole('radio', { name: pick }).click();
				await expect(page).toHaveURL(theirs + query);
				await expect(title(page, oren.displayName)).toBeVisible();
				expect(await seen(page)).toEqual({ push: 0, replace: 1 });
				await page.goBack();
				await expect(page).toHaveURL('/players');
			});
		}

		test(`goes once the page is known to be another player's (${path})`, async ({ page }) => {
			await setRules(page, [{ on: '/me/player$', delay: 1500 }]);
			await page.goto(`${theirs}?format=singles&preview=1`);
			await expect(main(page).getByRole('status')).toContainText('Loading this player');
			await expect(page).toHaveURL(`${theirs}?format=singles&preview=1`);
			await watchHistory(page);
			await expect(title(page, oren.displayName)).toBeVisible();
			await expect(page).toHaveURL(`${theirs}?format=singles`);
			await page.waitForLoadState('networkidle');
			expect(await seen(page)).toEqual({ push: 0, replace: 1 });
		});

		test(`never takes the player back when they are leaving (${path})`, async ({ page }) => {
			await setRules(page, [{ on: '/me/player$', hold: true }]);
			await page.goto(`${theirs}?format=singles&preview=1`);
			await expect(main(page).getByRole('status')).toContainText('Loading this player');

			// The next page's code is still on its way when the answer comes.
			let codeArrives = () => {};
			const held = new Promise<void>((resolve) => (codeArrives = resolve));
			let asked = () => {};
			const leaving = new Promise<void>((resolve) => (asked = resolve));
			await page.context().route('**/_app/immutable/**', async (route) => {
				asked();
				await held;
				await route.continue();
			});
			await mainNav(page).getByRole('link', { name: 'Players' }).click();
			await leaving;
			await release(page);
			await expect(title(page, oren.displayName)).toBeVisible();
			codeArrives();
			await expect(page).toHaveURL('/players');
			await expect(page.getByRole('heading', { level: 1, name: 'Players' })).toBeVisible();

			// Back on the page, the address still loses the parameter.
			await page.goBack();
			await expect(title(page, oren.displayName)).toBeVisible();
			await expect(page).toHaveURL(`${theirs}?format=singles`);
		});

		test(`stays on your own page, on a load, a reload and a pick (${path})`, async ({ page }) => {
			await setRules(page, [{ on: '/me/player$', delay: 800 }]);
			const open = async (how: () => Promise<unknown>, search: string) => {
				await how();
				await expect(main(page).getByRole('status')).toContainText('Loading this player');
				await watchHistory(page);
				await expect(note(page)).toBeVisible();
				await expect(title(page)).toBeVisible();
				await page.waitForLoadState('networkidle');
				await expect(page).toHaveURL(yours + search);
				expect(await seen(page)).toEqual({ push: 0, replace: 0 });
			};
			await open(() => page.goto(`${yours}?format=singles&preview=1`), '?format=singles&preview=1');
			await open(() => page.reload(), '?format=singles&preview=1');
			await picker(page).getByRole('radio', { name: 'Doubles' }).click();
			await expect(page).toHaveURL(`${yours}?preview=1`);
			await expect(note(page)).toBeVisible();
			expect(await seen(page)).toEqual({ push: 0, replace: 1 });
		});
	}
});

test.describe('links in the preview', () => {
	test('stay in it, down and up, with the format picked', async ({ page }) => {
		const on = async (path: string) => {
			await expect(page).toHaveURL(path);
			await expect(note(page)).toBeVisible();
			await expect(title(page)).toBeVisible();
		};
		await page.goto(MINE);
		await main(page).getByRole('link', { name: 'Insights' }).click();
		await on(`${INSIGHTS[0]}?preview=1`);
		await main(page).getByRole('link', { name: 'Partner stats' }).click();
		await on(`${INSIGHTS[2]}?preview=1`);
		await trail(page).getByRole('link', { name: 'Insights' }).click();
		await on(`${INSIGHTS[0]}?preview=1`);

		// A pick keeps it, and so does a reload.
		await page.getByTestId('format-picker').getByRole('radio', { name: 'Singles' }).click();
		await on(`${INSIGHTS[0]}?format=singles&preview=1`);
		await page.reload();
		await on(`${INSIGHTS[0]}?format=singles&preview=1`);
		await expect(page.getByTestId('rating-chart')).toHaveAttribute('data-format', 'singles');
		await main(page).getByRole('link', { name: 'All changes' }).click();
		await on(`${INSIGHTS[1]}?format=singles&preview=1`);
		await page.getByTestId('format-picker').getByRole('radio', { name: 'Doubles' }).click();
		await on(`${INSIGHTS[1]}?preview=1`);
		await page.getByTestId('format-picker').getByRole('radio', { name: 'Singles' }).click();
		await on(`${INSIGHTS[1]}?format=singles&preview=1`);
		await trail(page).getByRole('link', { name: 'Insights' }).click();
		await on(`${INSIGHTS[0]}?format=singles&preview=1`);
		await trail(page).getByRole('link', { name: tamsin.displayName }).click();
		await on(MINE);
		await trail(page).getByRole('link', { name: 'Players' }).click();
		await expect(page).toHaveURL('/players');
	});

	test("lead out through the note, a partner's own profile and How this works only", async ({
		page
	}) => {
		for (const path of [MINE, ...INSIGHTS.map((one) => `${one}?preview=1`)]) {
			await page.goto(path);
			await expect(title(page)).toBeVisible();
			const hrefs = await main(page)
				.getByRole('link')
				.evaluateAll((links) => links.map((link) => link.getAttribute('href') ?? ''));
			const stays = (href: string) =>
				href === MINE || (href.startsWith(`${MINE}/insights`) && /[?&]preview=1$/.test(href));
			const partner = (href: string) =>
				/^\/players\/P-[^/?]+$/.test(href) && path.includes('/partners');
			const out = hrefs.filter((href) => !stays(href) && !partner(href));
			// The rating history chart ends with How this works, to openpb.org (frontend#787).
			const how = path === `${INSIGHTS[0]}?preview=1` ? ['https://openpb.org/#how'] : [];
			expect(out.sort(), path).toEqual(['/', '/players', '/profile/privacy', ...how]);
		}
	});

	test('never open a match, and the words name the player', async ({ page }) => {
		for (const path of INSIGHTS) {
			for (const format of ['doubles', 'singles']) {
				await page.goto(`${path}?format=${format}&preview=1`);
				await expect(title(page)).toBeVisible();
				await expect(main(page).locator('a[href*="/matches/"]')).toHaveCount(0);
				await expect(main(page)).not.toContainText(/\byour? (record|have|rating|match)/i);
			}
		}
		// The partners page is the one with a line about the player.
		await page.goto(`${INSIGHTS[2]}?preview=1`);
		await expect(
			page.getByText(`${tamsin.displayName}'s record with each doubles partner.`)
		).toBeVisible();
	});

	test('the nav marks Players, not Home', async ({ page }) => {
		const links = mainNav(page);
		for (const path of INSIGHTS) {
			await page.goto(`${path}?preview=1`);
			await expect(title(page)).toBeVisible();
			await expect(links.locator('[aria-current="page"]')).toHaveCount(1);
			await expect(links.getByRole('link', { name: 'Players' })).toHaveAttribute(
				'aria-current',
				'page'
			);
			await page.goto(path);
			await expect(title(page)).toBeVisible();
			await expect(links.getByRole('link', { name: 'Home' })).toHaveAttribute(
				'aria-current',
				'page'
			);
		}
		expect(isPhone(page)).toBe(true);
	});
});

test.describe('your own view and the preview', () => {
	test('show the change a match made to your rating, and the preview only what others see', async ({
		page
	}) => {
		// 8 November, against Saul, whose account is inactive: only she sees the change.
		const inactive = page.getByTestId('feed-row').filter({ hasText: 'Sun 8 Nov' });
		const rating = inactive.getByTestId('feed-rating');
		await expect(rating).toHaveText('Rating \u22120.03');
		await page.goto(MINE);
		await expect(note(page)).toBeVisible();
		await expect(rating).toHaveText('Rating change not available');
		const feed = page.getByTestId('player-matches');
		await expect(
			feed.getByTestId('feed-row').filter({ hasText: 'Tue 27 Oct' }).getByTestId('feed-rating')
		).toHaveText('Rating +0.04');
		await expect(feed.getByRole('button', { name: /^Pilot rating/ })).toHaveCount(1);
	});

	const place = (page: Page) => main(page).getByText('Zorvale, Quenmarch');
	const stats = (page: Page) => page.getByTestId('format-stats');

	/** Go to an address of the app as a link on the page would, with no reload. */
	const follow = (page: Page, href: string) =>
		page.evaluate((to) => {
			const link = Object.assign(document.createElement('a'), { href: to, textContent: 'go' });
			document.querySelector('#main')!.append(link);
			link.click();
			link.remove();
		}, href);

	/** Record every moment the page shows owner data under the note. */
	async function watch(page: Page) {
		await page.evaluate(() => {
			const bad: string[] = [];
			(window as unknown as { bad: string[] }).bad = bad;
			new MutationObserver(() => {
				const area = document.querySelector('#main');
				const marked = area?.querySelector('[data-testid="own-profile-note"]') != null;
				const text = area?.textContent ?? '';
				if (marked && /Zorvale|Won \d|Pending/.test(text)) bad.push(`owner data: ${location.href}`);
				if (marked && area?.querySelector('[data-testid="format-stats"]')) {
					bad.push(`stats: ${location.href}`);
				}
			}).observe(document.body, { childList: true, subtree: true, characterData: true });
		});
	}
	const bad = (page: Page) => page.evaluate(() => (window as unknown as { bad: string[] }).bad);

	for (const slow of [false, true]) {
		test(`never mix, going either way, with Back and Forward${slow ? ', with slow reads' : ''}`, async ({
			page
		}) => {
			await setPrivacy(page, { stats_visibility: 'private', city_region_visibility: 'private' });
			if (slow) {
				// The owner's reads are the slow ones, so a late one would land on the preview.
				await setRules(page, [
					{ on: '/players/P-.*view_as', delay: 100 },
					{ on: '/players/P-', delay: 500 }
				]);
			}
			const yours = async (path: string) => {
				await expect(page).toHaveURL(path);
				await expect(title(page)).toBeVisible();
				await expect(note(page)).toHaveCount(0);
				await expect(place(page)).toBeVisible();
			};
			const others = async (path: string) => {
				await expect(page).toHaveURL(path);
				await expect(title(page)).toBeVisible();
				await expect(note(page)).toBeVisible();
				await expect(place(page)).toHaveCount(0);
				await expect(stats(page)).toHaveCount(0);
			};
			await page.goto('/');
			await watch(page);
			await yours('/');
			await page.goto('/settings');
			await watch(page);
			await page.getByRole('link', { name: 'Profile visibility' }).click();
			await page.getByRole('link', { name: 'See how others see your profile' }).click();
			await others(MINE);
			await expect(page.getByTestId('feed-count')).toHaveText('19 matches');
			await note(page).getByRole('link', { name: 'Home' }).click();
			await yours('/');
			await main(page).getByRole('link', { name: 'Insights' }).click();
			await yours(INSIGHTS[0]);
			await expect(stats(page)).toBeVisible();
			await page.goBack();
			await yours('/');
			await page.goBack();
			await others(MINE);
			// Others get no link to Insights while the stats are private, but they can open it.
			await expect(main(page).getByRole('link', { name: 'Insights' })).toHaveCount(0);
			await follow(page, `${INSIGHTS[0]}?preview=1`);
			await others(`${INSIGHTS[0]}?preview=1`);
			await expect(main(page).getByRole('link', { name: 'Partner stats' })).toHaveCount(0);
			await page.goBack();
			await others(MINE);
			await page.goForward();
			await others(`${INSIGHTS[0]}?preview=1`);
			expect(await bad(page)).toEqual([]);
		});
	}

	// The riskiest step: the page component stays, and only the address's `preview` changes.
	test('never mix when only ?preview=1 changes', async ({ page }) => {
		await setPrivacy(page, { stats_visibility: 'private', city_region_visibility: 'private' });
		await page.goto(INSIGHTS[0]);
		await watch(page);
		await expect(stats(page)).toBeVisible();
		await setRules(page, [
			{ on: '/players/P-.*view_as', delay: 100 },
			{ on: '/players/P-', delay: 600 }
		]);
		await mainNav(page).getByRole('link', { name: 'Players' }).click();
		await expect(page).toHaveURL('/players');
		// Two entries of the same route next to each other, as a link to the preview would leave.
		await follow(page, INSIGHTS[0]);
		await expect(page).toHaveURL(INSIGHTS[0]);
		// Leave while your own reads are still out.
		await follow(page, `${INSIGHTS[0]}?preview=1`);
		await expect(page).toHaveURL(`${INSIGHTS[0]}?preview=1`);
		await expect(note(page)).toBeVisible();
		await expect(title(page)).toBeVisible();
		await expect(stats(page)).toHaveCount(0);

		const reads = playerReads(page, tamsin.code);
		await page.goBack();
		await expect(page).toHaveURL(INSIGHTS[0]);
		await expect(note(page)).toHaveCount(0);
		await expect(stats(page)).toBeVisible();
		await expect(place(page)).toBeVisible();
		expect(reads.length).toBeGreaterThan(0);
		expect(previewed(reads)).toEqual([]);

		reads.length = 0;
		await page.goForward();
		await expect(note(page)).toBeVisible();
		await expect(title(page)).toBeVisible();
		await expect(stats(page)).toHaveCount(0);
		expect(reads.length).toBeGreaterThan(0);
		expect(previewed(reads)).toEqual(reads);
		expect(await bad(page)).toEqual([]);
	});
});

test.describe('when a read fails', () => {
	const failed = (page: Page) => page.getByText("This player didn't load.");
	const again = (page: Page) => page.getByRole('button', { name: 'Try again' });

	test('reads nothing of the page until it knows whose it is', async ({ page }) => {
		await setRules(page, [{ on: '/me/player$', delay: 800 }]);
		const reads = playerReads(page, tamsin.code);
		for (const path of [MINE, `${INSIGHTS[0]}?preview=1`]) {
			reads.length = 0;
			await page.goto(path);
			await expect(main(page).getByRole('status')).toContainText('Loading this player');
			expect(reads).toEqual([]);
			await expect(note(page)).toBeVisible();
			await expect(title(page)).toBeVisible();
			expect(previewed(reads)).toEqual(reads);
		}
		// The reads of your own view don't wait for it. The page shows once both are in.
		await page.goto(INSIGHTS[0]);
		await expect.poll(() => reads.filter((read) => !previewed([read]).length)).not.toEqual([]);
		await expect(title(page)).toBeVisible();
		await expect(note(page)).toHaveCount(0);
	});

	test('asks the backend whose page it is when your own player cannot be read', async ({
		page
	}) => {
		await setRules(page, [{ on: '/me/player$', status: 500 }]);
		const reads = playerReads(page, tamsin.code);
		await page.goto(MINE);
		await expect(note(page)).toBeVisible();
		await expect(title(page)).toBeVisible();
		expect(previewed(reads)).toEqual(reads);

		// Another player's page: one question, then the page as always.
		const theirs = playerReads(page, oren.code);
		await page.goto(`/players/${oren.code}`);
		await expect(title(page, oren.displayName)).toBeVisible();
		await expect(note(page)).toHaveCount(0);
		expect(previewed(theirs)).toEqual(['?view_as=signed_in']);

		// Your own Insights never asks.
		reads.length = 0;
		await page.goto(INSIGHTS[0]);
		await expect(title(page)).toBeVisible();
		expect(previewed(reads)).toEqual([]);
	});

	test('shows no view at all when that fails too, and Try again asks again', async ({ page }) => {
		const rules = [
			{ on: '/me/player$', status: 500 },
			{ on: 'view_as', status: 500 }
		];
		await setRules(page, rules);
		const reads = playerReads(page, tamsin.code);
		for (const path of [MINE, `${INSIGHTS[1]}?preview=1`]) {
			await setRules(page, rules);
			reads.length = 0;
			await page.goto(path);
			await expect(failed(page)).toBeVisible();
			await expect(title(page)).toHaveCount(0);
			expect(reads).toEqual(['?view_as=signed_in']);
			await setRules(page, rules.slice(0, 1));
			await again(page).focus();
			await page.keyboard.press('Enter');
			await expect(title(page)).toBeVisible();
			await expect(title(page)).toBeFocused();
			await expect(note(page)).toBeVisible();
			expect(previewed(reads)).toEqual(reads);
		}
	});

	test('keeps the note when a preview read fails, and Try again reads the preview', async ({
		page
	}) => {
		await setRules(page, [{ on: `${tamsin.code}\\?view_as`, status: 500 }]);
		const reads = playerReads(page, tamsin.code);
		await page.goto(MINE);
		await expect(failed(page)).toBeVisible();
		await expect(note(page)).toBeVisible();
		await setRules(page, []);
		await again(page).click();
		await expect(title(page)).toBeVisible();
		await expect(note(page)).toBeVisible();

		// One section of the page.
		await setRules(page, [{ on: '/matches\\?', status: 500 }]);
		await page.goto(MINE);
		const feed = page.getByTestId('player-matches');
		await expect(feed.getByRole('button', { name: 'Try again' })).toBeVisible();
		await expect(note(page)).toBeVisible();
		await setRules(page, []);
		await feed.getByRole('button', { name: 'Try again' }).click();
		await expect(feed.getByTestId('feed-count')).toHaveText('19 matches');
		expect(previewed(reads)).toEqual(reads);
	});

	test('keeps the note when the backend refuses the preview', async ({ page }) => {
		for (const [status, words] of [
			[422, "This player didn't load."],
			[404, "We couldn't find this page"]
		] as const) {
			await setRules(page, [{ on: `${tamsin.code}\\?view_as`, status, code: 'refused' }]);
			await page.goto(MINE);
			await expect(page.getByText(words)).toBeVisible();
			await expect(note(page)).toBeVisible();
		}
	});
});

for (const height of [640, 700]) {
	test(`shows the preview loading on a 320 by ${height} phone`, async ({ page }) => {
		await page.setViewportSize({ width: 320, height });
		await setRules(page, [{ on: `${tamsin.code}\\?view_as`, delay: 2500 }]);
		const spinner = main(page).locator('[data-slot="loading-state"] svg');
		for (const path of [MINE, ...INSIGHTS.map((one) => `${one}?preview=1`)]) {
			await page.goto(path);
			await expect(note(page)).toBeVisible();
			await expect(spinner).toBeVisible();
			const box = (await spinner.boundingBox())!;
			const bar = (await mainNav(page).boundingBox())!;
			// All of it is on the screen, under the note and above the tab bar.
			const callout = (await note(page).boundingBox())!;
			expect(box.y, path).toBeGreaterThan(callout.y + callout.height);
			expect(box.y + box.height, path).toBeLessThanOrEqual(bar.y);
		}
	});
}

test('the preview fits a 320px phone', async ({ page }) => {
	await page.setViewportSize({ width: 320, height: 700 });
	for (const path of [MINE, ...INSIGHTS.map((one) => `${one}?preview=1`)]) {
		await page.goto(path);
		await expect(note(page)).toBeVisible();
		await expect(title(page)).toBeVisible();
		const fits = await page.evaluate(
			() => document.documentElement.scrollWidth <= document.documentElement.clientWidth
		);
		expect(fits, path).toBe(true);
	}
});
