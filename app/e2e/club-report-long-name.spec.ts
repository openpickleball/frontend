import { expect, test } from './fixtures';
import { CLUBS, MOCK_PASSWORD, UNGRANTED_CLUB, VERIFIED_EMAIL } from '../src/lib/mocks/fixtures';
import { signIn } from './helpers';

// Defect (frontend#993): a long word in a club's name made the "Report this club" dialog scroll
// sideways at 320px. The dialog scrolls by itself, so the page behind it never shows it. Runs against
// PUBLIC_API_MOCK=all. Made-up clubs only.

const NAMES = [
	['a long word', 'Donaudampfschifffahrtsgesellschaft Club'],
	['45 letters with no space', 'Brindlequay'.repeat(5).slice(0, 45)]
] as const;

for (const scheme of ['light', 'dark'] as const) {
	for (const [kind, name] of NAMES) {
		for (const size of ['100%', '200%']) {
			test(`the report dialog fits 320px with ${kind} at ${size} text (${scheme})`, async ({
				page
			}) => {
				await page.emulateMedia({ colorScheme: scheme });
				await page.setViewportSize({ width: 320, height: 568 });
				await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
				await page.evaluate(
					([clubs, code, name]) =>
						window.__openMock!.edit((state) => {
							state.clubs = clubs.map((club) => (club.code === code ? { ...club, name } : club));
						}),
					[structuredClone([...CLUBS]), UNGRANTED_CLUB, name] as const
				);
				await page.goto(`/clubs/${UNGRANTED_CLUB}`);
				await expect(page.getByRole('heading', { level: 1, name })).toBeVisible();
				await page.evaluate((size) => (document.documentElement.style.fontSize = size), size);
				await page.getByRole('button', { name: 'Report this club' }).click();
				const dialog = page.getByRole('dialog', { name: 'Report this club' });
				await expect(dialog.getByText(name)).toBeVisible();
				const overflow = await dialog.evaluate((box) => box.scrollWidth - box.clientWidth);
				expect(overflow).toBe(0);
			});
		}
	}
}
