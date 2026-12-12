import { expect, test } from './fixtures';
import { MOCK_PASSWORD, VERIFIED_EMAIL } from '../src/lib/mocks/fixtures';
import { signIn } from './helpers';

// Runs against PUBLIC_API_MOCK=all. Needs the app's own font: the line fits with 6px to spare.
test.use({ viewport: { width: 320, height: 720 } });

test('a Doubles search row keeps its rating and the widest mark on one line at 320px', async ({
	page
}) => {
	await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
	await page.goto('/players?q=oren');
	const row = page.locator('main').getByRole('link', { name: /Oren Quill/ });
	// Doubles is the first rating in the row.
	const mark = row.getByRole('img', { name: 'Reliability: Reliable' }).first();
	await expect(mark).toBeVisible();
	const doubles = (await row.getByText('Doubles', { exact: true }).boundingBox())!;
	const markBox = (await mark.boundingBox())!;
	const value = (await row.getByText('3.79', { exact: true }).boundingBox())!;
	expect(markBox.x).toBeGreaterThanOrEqual(value.x + value.width);
	expect(value.x).toBeGreaterThanOrEqual(doubles.x + doubles.width);
	expect(markBox.y).toBeLessThan(value.y + value.height);
	expect(value.y).toBeLessThan(doubles.y + doubles.height);
});
