import { expect, test } from './fixtures';
import { ESTIMATE_SCREENS } from './helpers';

// Remove your estimated rating (frontend#982) after a failure, with large text on a small phone:
// the dialog is taller than the screen then, so it has to scroll, and nothing may pass its sides.

test('a failed removal can be read whole at 200% text, 320 x 568', async ({ page }) => {
	await page.setViewportSize({ width: 320, height: 568 });
	await page.addInitScript(() => {
		const set = () => {
			if (document.documentElement) document.documentElement.style.fontSize = '200%';
		};
		set();
		document.addEventListener('DOMContentLoaded', set);
		// The mock worker answers in the page, so fail the removal there.
		const real = window.fetch;
		window.fetch = async (input, init) => {
			const request = new Request(input, init);
			return request.method === 'PATCH' ? new Response('{}', { status: 500 }) : real(request);
		};
	});
	const [, , removal] = ESTIMATE_SCREENS;
	await removal.open(page);
	const dialog = page.getByRole('alertdialog');
	await dialog.getByRole('button', { name: 'Remove' }).click();
	await expect(dialog.getByRole('alert')).toBeVisible();

	for (const part of [
		dialog.getByRole('heading'),
		dialog.getByRole('alert'),
		dialog.getByRole('button', { name: 'Remove' }),
		dialog.getByRole('button', { name: 'Cancel' })
	]) {
		await part.evaluate((element) => element.scrollIntoView({ block: 'start' }));
		const box = (await part.boundingBox())!;
		expect.soft(box.y, 'its top is on the screen').toBeGreaterThanOrEqual(0);
		expect.soft(box.x, 'its left side is on the screen').toBeGreaterThanOrEqual(0);
		expect.soft(box.x + box.width, 'its right side is on the screen').toBeLessThanOrEqual(320);
	}
	const over = await dialog.evaluate((element) => element.scrollWidth - element.clientWidth);
	expect(over, 'the dialog scrolls sideways').toBe(0);
});
