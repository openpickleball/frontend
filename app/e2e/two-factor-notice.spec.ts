import { expect, test } from './fixtures';
import { EVENT_MATCH, MOCK_PASSWORD, ORGANIZER_EMAIL } from '../src/lib/mocks/fixtures';
import { signIn } from './helpers';
import { LEAGUE } from './uploads';

// The two-factor notice on an Event's pages is as wide as the page's column (plan
// `organizer-work-first`). It was a strip about 36px wide, with its words past its edge. Runs
// against PUBLIC_API_MOCK=all, as a made-up admin who has no two-factor.

for (const [name, path] of [
	["an Event's page", LEAGUE],
	["an Event match's page", `${LEAGUE}/matches/${EVENT_MATCH}`]
]) {
	test(`the two-factor notice fills the column on ${name}`, async ({ page }) => {
		await page.setViewportSize({ width: 390, height: 844 });
		await signIn(page, ORGANIZER_EMAIL, MOCK_PASSWORD);
		await page.goto(path);
		const notice = page
			.getByRole('main')
			.getByRole('status')
			.filter({ hasText: 'Organizer actions need two-factor authentication.' });
		await expect(notice).toBeVisible();
		await expect(
			page.getByRole('main').getByRole('link', { name: 'Set up two-factor' })
		).toHaveCount(1);
		const column = (await page.getByRole('navigation', { name: 'Breadcrumb' }).boundingBox())!;
		const box = (await notice.boundingBox())!;
		expect(box.x).toBeCloseTo(column.x, 0);
		expect(box.width).toBeCloseTo(column.width, 0);
	});
}
