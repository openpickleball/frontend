import { expect, test } from './fixtures';
import { MOCK_PASSWORD, PLAYERS, VERIFIED_EMAIL } from '../src/lib/mocks/fixtures';
import { signIn } from './helpers';

// The mocks save their state after every answer. A spec that edited the saved copy lost its edit
// when an answer came after it (frontend#629), so specs change the state with
// `window.__openMock.edit`. Runs against PUBLIC_API_MOCK=all. The player and the name are made up.

const kit = PLAYERS.find((player) => player.key === 'kit')!;

test('an edit of the mock state stays when an answer comes after it', async ({ page }) => {
	await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
	const { saved, status } = await page.evaluate(
		async ({ code, name }) => {
			const late = fetch('/api/v1/status/ratings');
			window.__openMock!.edit((state) => {
				state.players.find((player) => player.code === code)!.displayName = name;
			});
			// Read before any answer can come, because an answer saves the state too.
			const saved = sessionStorage.getItem('open-mock-state-v5')?.includes(name);
			return { saved, status: (await late).status };
		},
		{ code: kit.code, name: 'Kit Edited' }
	);
	expect(saved).toBe(true);
	expect(status).toBe(200);

	await page.goto(`/players/${kit.code}`);
	await expect(page.getByRole('heading', { level: 1, name: 'Kit Edited' })).toBeVisible();
});
