import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { MOCK_PASSWORD, PLAYERS, VERIFIED_EMAIL } from '../src/lib/mocks/fixtures';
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
