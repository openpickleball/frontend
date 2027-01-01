import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import {
	GRANTED_CLUB,
	MOCK_PASSWORD,
	PLAYERS,
	TARNWICK_CLUB,
	UNGRANTED_CLUB,
	VERIFIED_EMAIL
} from '../src/lib/mocks/fixtures';
import { addRanked, setClubMatches, setClubs } from './club-members';
import { signIn } from './helpers';

// frontend#866: a page doesn't jump when its content replaces the loading state. Each API answer
// is held for a fixed time, so the loading states show, and the browser's own layout shifts are
// added up. Signed in as Tamsin Vale (player@example.com), a made-up player.

const tamsin = PLAYERS.find((p) => p.key === 'tamsin')!;
/** A good layout shift score (CLS) is this or less. */
const GOOD = 0.1;
const NOTIFICATIONS = '/api/v1/me/notifications';

declare global {
	interface Window {
		__shift: number;
	}
}

test.use({ viewport: { width: 390, height: 844 } });

test.beforeEach(async ({ page }) => {
	await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
	await expect(page.getByTestId('ratings')).toBeVisible();
	await page.addInitScript(() => {
		const real = window.fetch;
		window.fetch = async (input, init) => {
			const answer = await real(input, init);
			const { pathname } = new URL(input instanceof Request ? input.url : input, location.href);
			if (/^\/(api|_allauth)\//.test(pathname)) await new Promise((done) => setTimeout(done, 250));
			return answer;
		};
		// Every shift counts, however far apart, so this is never less than the CLS.
		window.__shift = 0;
		new PerformanceObserver((list) => {
			for (const entry of list.getEntries() as (PerformanceEntry & {
				value: number;
				hadRecentInput: boolean;
			})[]) {
				if (!entry.hadRecentInput) window.__shift += entry.value;
			}
		}).observe({ type: 'layout-shift', buffered: true });
	});
});

/** The score once every answer is in and drawn: a shift is reported after the frame it is in. */
async function score(page: Page): Promise<number> {
	await page.waitForLoadState('networkidle');
	await expect(page.locator('#main [data-slot="loading-state"]')).toHaveCount(0);
	return page.evaluate(
		() =>
			new Promise<number>((done) =>
				requestAnimationFrame(() => requestAnimationFrame(() => done(window.__shift)))
			)
	);
}

test('Matches stays put as it loads', async ({ page }) => {
	await page.goto(`/players/${tamsin.code}/matches`);
	await expect(page.getByTestId('range')).toBeVisible();
	expect(await score(page)).toBeLessThanOrEqual(GOOD);
});

test('Profile details stays put as it loads', async ({ page }) => {
	await page.goto('/profile/details');
	await expect(page.locator('#profile-city')).toBeVisible();
	expect(await score(page)).toBeLessThanOrEqual(GOOD);
});

test('Profile details stays put when it opens from Settings', async ({ page }) => {
	await page.goto('/settings');
	await expect(page.getByRole('switch', { name: /recorded/i })).toBeVisible();
	await score(page);
	// Pressed in the page: the browser leaves out shifts soon after a real press.
	await page.getByRole('link', { name: /Profile details/ }).evaluate((link: HTMLElement) => {
		window.__shift = 0;
		link.click();
	});
	await expect(page.locator('#profile-city')).toBeVisible();
	expect(await score(page)).toBeLessThanOrEqual(GOOD);
});

test('A club stays put as it loads', async ({ page }) => {
	await page.goto(`/clubs/${GRANTED_CLUB}`);
	await expect(page.getByRole('region', { name: 'Members' }).getByRole('listitem')).toHaveCount(6);
	expect(await score(page)).toBeLessThanOrEqual(GOOD);
});

// The rankings are above the members, and the matches below them. No list waits for another.
for (const [last, ranked, played] of [
	['rankings', 0, 1],
	['members', 0, 1],
	['matches', 0, 1],
	['rankings', 1, 1],
	['members', 1, 1],
	['matches', 1, 0],
	['matches', 1, 1],
	['matches', 1, 5],
	['rankings', 1, 5],
	['members', 1, 0],
	['rankings', 25, 1],
	['members', 25, 1],
	['matches', 25, 5]
] as const) {
	for (const width of [390, 1280]) {
		test(`A club stays put when its ${last} come last (${ranked} ranked, ${played} played, ${width}px)`, async ({
			page
		}) => {
			await page.setViewportSize({ width, height: 844 });
			if (ranked > 1) await addRanked(page, 30);
			await setClubMatches(page, played);
			if (ranked === 0) {
				await page.evaluate(() =>
					window.__openMock!.edit((state) => {
						state.ratings = {};
					})
				);
			}
			await page.addInitScript((last) => {
				const slowed = window.fetch;
				window.fetch = async (input, init) => {
					const answer = await slowed(input, init);
					const { pathname } = new URL(input instanceof Request ? input.url : input, location.href);
					if (pathname.endsWith(`/${last}`)) await new Promise((done) => setTimeout(done, 500));
					return answer;
				};
			}, last);
			await page.goto(`/clubs/${GRANTED_CLUB}`);
			const rows = (name: string) =>
				page.getByRole('region', { name, exact: true }).getByRole('listitem');
			if (ranked === 0) await expect(page.getByText('No Doubles rankings to show')).toBeVisible();
			await expect(rows('Rankings')).toHaveCount(ranked);
			await expect(rows('Members').first()).toBeVisible();
			if (played === 0) await expect(page.getByText('No matches to show')).toBeVisible();
			await expect(rows('Matches')).toHaveCount(played);
			expect(await score(page)).toBeLessThanOrEqual(GOOD);
		});
	}
}

// Home waits for your clubs, its last section, and Simple Home for the links to them (frontend#993).
for (const view of ['standard', 'simple'] as const) {
	for (const clubs of [[], [GRANTED_CLUB, UNGRANTED_CLUB, TARNWICK_CLUB]]) {
		for (const last of ['clubs', 'ratings']) {
			for (const width of [390, 1280]) {
				test(`Home stays put when its ${last} come last (${view}, ${clubs.length} clubs, ${width}px)`, async ({
					page
				}) => {
					await page.setViewportSize({ width, height: 844 });
					await setClubs(page, clubs, clubs[0] ?? null);
					await page.addInitScript(
						([last, view]) => {
							if (view === 'simple') localStorage.setItem('simple-view', 'on');
							const slowed = window.fetch;
							window.fetch = async (input, init) => {
								const answer = await slowed(input, init);
								const { pathname } = new URL(
									input instanceof Request ? input.url : input,
									location.href
								);
								if (pathname.endsWith(`/${last}`)) {
									await new Promise((done) => setTimeout(done, 500));
								}
								return answer;
							};
						},
						[last, view]
					);
					await page.goto('/');
					await expect(
						page.getByText(view === 'simple' ? 'Your doubles rating' : 'Recent matches')
					).toBeVisible();
					const shift = await score(page);
					await expect(page.locator('#main a[href^="/clubs/"]')).toHaveCount(clubs.length);
					expect(shift).toBeLessThanOrEqual(GOOD);
				});
			}
		}
	}
}

test('Community stays put as it loads', async ({ page }) => {
	await page.goto('/insights/community');
	await expect(page.getByTestId('prediction-limits')).toBeVisible();
	expect(await score(page)).toBeLessThanOrEqual(GOOD);
});

// Where you stand (frontend#1001) comes first and its groups load on their own, so it holds their
// place: with the bar in Doubles, and with no bar in Singles.
for (const width of [390, 1280]) {
	for (const [format, text] of [
		['doubles', 'These compare your rating now'],
		['singles', 'You need a settled singles rating']
	]) {
		test(`Insights stays put as it loads (${format}, ${width}px)`, async ({ page }) => {
			await page.setViewportSize({ width, height: 844 });
			await page.goto(`/players/${tamsin.code}/insights?format=${format}`);
			await expect(page.getByText(text)).toBeVisible();
			expect(await score(page)).toBeLessThanOrEqual(GOOD);
		});
	}
}

// The page can't show Where you stand before it knows that the page is yours, which is a read of its
// own. So the page waits for that read too, however late it is.
for (const width of [390, 1280]) {
	for (const format of ['doubles', 'singles']) {
		test(`Insights stays put when whose page it is comes last (${format}, ${width}px)`, async ({
			page
		}) => {
			await page.addInitScript(() => {
				const slowed = window.fetch;
				window.fetch = async (input, init) => {
					const answer = await slowed(input, init);
					const { pathname } = new URL(input instanceof Request ? input.url : input, location.href);
					if (pathname === '/api/v1/me/player') await new Promise((done) => setTimeout(done, 500));
					return answer;
				};
			});
			await page.setViewportSize({ width, height: 844 });
			await page.goto(`/players/${tamsin.code}/insights?format=${format}`);
			await expect(page.getByRole('heading', { name: 'Where you stand' })).toBeVisible();
			expect(await score(page)).toBeLessThanOrEqual(GOOD);
		});
	}
}

// The space Where you stand holds while its groups load has to fit every answer, not only the mock's:
// one joined reason, two of them, and a backend without the groups (a 404), with the bar (Doubles)
// and without it (Singles).
const ANSWERS: [string, string, string | null][] = [
	['a bar and one joined reason', 'doubles', 'provisional'],
	['a bar and two reasons', 'doubles', 'not_enough_players'],
	['no bar and two reasons', 'singles', 'under_18'],
	['a bar and a 404', 'doubles', null],
	['no bar and a 404', 'singles', null]
];
for (const width of [390, 1280]) {
	for (const [name, format, reason] of ANSWERS) {
		test(`Insights stays put with ${name} (${width}px)`, async ({ page }) => {
			await page.addInitScript((reason) => {
				const slowed = window.fetch;
				window.fetch = async (input, init) => {
					const answer = await slowed(input, init);
					const { pathname } = new URL(input instanceof Request ? input.url : input, location.href);
					if (pathname !== '/api/v1/me/insights/group-standing') return answer;
					// Read in full, or the page's network never goes idle.
					const sent = await answer.json();
					if (reason === null) {
						return Response.json({ code: 'not_found', message: 'Not found.' }, { status: 404 });
					}
					const none = { standing: null, group: null, released_on: null, reason };
					return Response.json({ ...sent, age: none, division: none });
				};
			}, reason);
			await page.setViewportSize({ width, height: 844 });
			const answered = page.waitForResponse((response) =>
				response.url().includes('/me/insights/group-standing')
			);
			await page.goto(`/players/${tamsin.code}/insights?format=${format}`);
			await answered;
			await expect(page.getByTestId('player-rating-history')).toBeVisible();
			const shift = await score(page);
			const groups = page.getByRole('group', { name: /^In your/ });
			await expect(groups).toHaveCount(reason === null ? 0 : reason === 'provisional' ? 1 : 2);
			expect(shift).toBeLessThanOrEqual(GOOD);
		});
	}
}

test('the footer waits below the screen, and comes back when the page fails', async ({ page }) => {
	await page.addInitScript((path) => {
		const slowed = window.fetch;
		window.fetch = async (input, init) => {
			const answer = await slowed(input, init);
			const { pathname } = new URL(input instanceof Request ? input.url : input, location.href);
			return pathname === path ? new Response('{}', { status: 500 }) : answer;
		};
		// Whether the footer was on the screen in any frame with a loading state.
		const seen = Object.assign(window, { madeUpSeen: { loading: 0, footer: 0 } }).madeUpSeen;
		const look = () => {
			const footer = document.querySelector('footer');
			if (footer && document.querySelector('#main [data-slot="loading-state"]')) {
				seen.loading++;
				if (footer.getBoundingClientRect().top < innerHeight) seen.footer++;
			}
			requestAnimationFrame(look);
		};
		look();
	}, NOTIFICATIONS);
	await page.goto('/notifications');
	await expect(page.getByText("Your notifications didn't load.")).toBeVisible();
	const seen = await page.evaluate(
		() => (window as unknown as { madeUpSeen: Record<string, number> }).madeUpSeen
	);
	expect(seen.loading).toBeGreaterThan(0);
	expect(seen.footer).toBe(0);
	await expect(page.getByRole('link', { name: /View the source code/ })).toBeInViewport();
});
