import { expect, test } from './fixtures';
import { MANAGER_EMAIL, PLAYERS } from '../src/lib/mocks/fixtures';
import { signInWithCode } from './helpers';

// A message on a field of the upload form is on the screen with its field (plan
// `organizer-work-first`, criterion 13). The score cap's is under the field's help, so it was
// behind the tab bar on a small phone. Runs against PUBLIC_API_MOCK=all, with a made-up file.

const code = (key: string) => PLAYERS.find((p) => p.key === key)!.code;
const HEADER =
	'matchType,scoreType,event,date,playerA1,playerA1Id,playerA2,playerA2Id,playerB1,playerB1Id,playerB2,playerB2Id,teamAGame1,teamBGame1,teamAGame2,teamBGame2,teamAGame3,teamBGame3,teamAGame4,teamBGame4,teamAGame5,teamBGame5';
const CSV = {
	name: 'results.csv',
	mimeType: 'text/csv',
	buffer: Buffer.from(
		`${HEADER}\nS,RALLY,,2026-10-10,,${code('kit')},,,,${code('bea')},,,11,7,,,,,,,,`
	)
};

test.use({ viewport: { width: 320, height: 720 } });

test("the score cap's message is not behind the tab bar", async ({ page }) => {
	await page.clock.setFixedTime(new Date('2026-10-20T12:00:00Z'));
	await signInWithCode(page, MANAGER_EMAIL);
	await page.goto('/organizer/events/E-SEED-0002');
	await page.getByLabel('CSV file').setInputFiles(CSV);
	await page.getByText('Win by and score cap', { exact: true }).click();
	const cap = page.getByLabel('Score cap (optional)');
	await cap.fill('9');
	// The field is the last thing above the tab bar, as after a Tab to it.
	await cap.evaluate((field) => field.scrollIntoView({ block: 'end' }));
	await cap.press('Enter');

	const message = page.getByText('Enter a score cap above the game target, or none.');
	await expect(message).toBeVisible();
	await expect(cap).toBeFocused();
	// Role queries leave out the side nav, which has the same name and is hidden on a phone.
	const topBar = (await page.getByRole('banner').boundingBox())!;
	const tabBar = (await page.getByRole('navigation', { name: 'Main' }).boundingBox())!;
	for (const part of [cap, message]) {
		await expect
			.poll(async () => {
				const box = (await part.boundingBox())!;
				return box.y >= topBar.y + topBar.height && box.y + box.height <= tabBar.y;
			})
			.toBe(true);
	}
});
