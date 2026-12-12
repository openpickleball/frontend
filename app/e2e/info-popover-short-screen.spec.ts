import AxeBuilder from '@axe-core/playwright';
import { expect, test } from './fixtures';
import { MOCK_PASSWORD, PLAYERS, VERIFIED_EMAIL } from '../src/lib/mocks/fixtures';
import { signIn } from './helpers';

// Runs against PUBLIC_API_MOCK=all. The mock sends no external reliability for Singles or Doubles,
// so the page adds a made-up one to its answer: the longest the ratings popover gets.
const oren = PLAYERS.find((p) => p.key === 'oren')!;

for (const viewport of [
	{ width: 320, height: 480 },
	{ width: 667, height: 375 }
]) {
	test(`the ratings popover scrolls by touch at ${viewport.width}x${viewport.height}`, async ({
		page
	}) => {
		await page.addInitScript(() => {
			const real = window.fetch;
			window.fetch = async (...args) => {
				const response = await real(...args);
				const url = args[0] instanceof Request ? args[0].url : String(args[0]);
				if (!response.ok || !/\/players\/[^/]+\/ratings/.test(url)) return response;
				const body = await response.json();
				for (const format of ['doubles', 'singles']) {
					if (body.ratings[format]) body.ratings[format].imported_reliability = 45;
				}
				return Response.json(body);
			};
		});
		await page.setViewportSize(viewport);
		await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
		await page.goto(`/players/${oren.code}`);
		await page.getByRole('button', { name: 'About these ratings' }).tap();
		const popover = page.getByRole('dialog', { name: 'About these ratings' });
		const last = popover.getByText('Last played 12 Nov 2026. Reliability from an external rating');
		await expect(last).toBeAttached();

		const box = (await popover.boundingBox())!;
		expect(box.x).toBeGreaterThanOrEqual(0);
		expect(box.y).toBeGreaterThanOrEqual(0);
		expect(box.x + box.width).toBeLessThanOrEqual(viewport.width);
		expect(box.y + box.height).toBeLessThanOrEqual(viewport.height);

		// A finger drags the text up until the last line shows.
		const touch = await page.context().newCDPSession(page);
		const x = box.x + box.width / 2;
		const drag = async () => {
			for (const part of [0.9, 0.7, 0.4, 0.1]) {
				await touch.send('Input.dispatchTouchEvent', {
					type: part === 0.9 ? 'touchStart' : 'touchMove',
					touchPoints: [{ x, y: box.y + box.height * part }]
				});
			}
			await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
		};
		await expect(async () => {
			await drag();
			await expect(last).toBeInViewport({ ratio: 0.99, timeout: 500 });
		}).toPass({ timeout: 10_000 });
		await expect(popover).toBeVisible();

		const results = await new AxeBuilder({ page })
			.include('[data-slot="popover-content"]')
			.withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
			.analyze();
		expect(results.violations).toEqual([]);
	});
}
