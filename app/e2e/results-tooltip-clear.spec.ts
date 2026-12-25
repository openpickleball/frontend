import { expect, test } from './fixtures';
import { MOCK_PASSWORD, PLAYERS, VERIFIED_EMAIL } from '../src/lib/mocks/fixtures';
import { signIn } from './helpers';
import { largeText } from './toast-helpers';

// "Results against your rating" (frontend#798): the tooltip never covers the dot it is about or the
// ring around it, which is how a keyboard player sees where the focus is. Runs against
// PUBLIC_API_MOCK=all, signed in as the made-up player Tamsin Vale. The clock is fixed near her mock
// matches.

const tamsin = PLAYERS.find((p) => p.key === 'tamsin')!;

test.beforeEach(async ({ page }) => {
	await page.clock.setFixedTime(new Date('2026-12-12T12:00:00Z'));
	await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
});

for (const [width, text] of [
	[320, 100],
	[375, 100],
	[1280, 100],
	[320, 200],
	[390, 200]
]) {
	for (const [format, count] of [
		['doubles', 7],
		['singles', 8]
	] as const) {
		test(`the tooltip is clear of each focused dot's ring (${format}, ${width}px, ${text}% text)`, async ({
			page
		}) => {
			await page.setViewportSize({ width, height: 800 });
			if (text === 200) await largeText(page);
			await page.goto(`/players/${tamsin.code}/insights?format=${format}`);
			const chart = page.getByTestId('results-chart');
			const dots = chart.getByTestId('results-dot');
			await expect(dots).toHaveCount(count);
			const wrong: string[] = [];
			for (let index = 0; index < count; index++) {
				await dots.nth(index).focus();
				await expect(chart.getByTestId('chart-tooltip')).toBeVisible();
				await expect(dots.nth(index).locator('circle[r="9"]')).toHaveCount(1);
				const found = await chart.evaluate(async (figure) => {
					// The box is placed by its own width, read once it is drawn.
					for (let frame = 0; frame < 2; frame++) await new Promise(requestAnimationFrame);
					const svg = figure.querySelector('svg')!.getBoundingClientRect();
					const tip = figure
						.querySelector('[data-testid="chart-tooltip"]')!
						.getBoundingClientRect();
					const circle = figure.querySelector('circle[r="9"]')!;
					const value = (name: string) => Number(circle.getAttribute(name));
					const radius = value('r') + value('stroke-width') / 2;
					const [x, y] = [svg.left + value('cx'), svg.top + value('cy')];
					return {
						covered:
							tip.left < x + radius &&
							tip.right > x - radius &&
							tip.top < y + radius &&
							tip.bottom > y - radius,
						outside: tip.left < svg.left - 0.5 || tip.right > svg.right + 0.5
					};
				});
				if (found.covered) wrong.push(`dot ${index + 1} is covered`);
				if (found.outside) wrong.push(`dot ${index + 1}: the tooltip leaves the chart`);
			}
			expect(wrong).toEqual([]);
		});
	}
}
