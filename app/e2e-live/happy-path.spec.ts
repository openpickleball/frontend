import { expect, test } from '../e2e/fixtures';
import { signIn } from '../e2e/helpers';

// The live happy path: sign in, record a singles match, see it wait for the other team, and find
// it in the matches list. It talks to the real local backend (see "Live happy path" in
// app/README.md). It skips, with the reason, when the backend or the settings are missing.
//
// It adds one pending match to the local database on every run.

const API = 'http://127.0.0.1:8000';
const MATCH_URL = /\/matches\/(M-[0-9A-Z]{4}-[0-9A-Z]{4}-[0-9A-Z]{4})$/;

const email = process.env.LIVE_EMAIL;
const password = process.env.LIVE_PASSWORD;
const opponent = process.env.LIVE_OPPONENT_CODE;

// The list reporter does not print a skip reason, so say it on the console too.
function skip(reason: string): never {
	console.warn(`e2e:live skipped. ${reason}`);
	test.skip(true, reason);
	throw new Error(reason);
}

test('signs in, records a singles match and sees it in the list', async ({ page }) => {
	const missing = [
		['LIVE_EMAIL', email],
		['LIVE_PASSWORD', password],
		['LIVE_OPPONENT_CODE', opponent]
	]
		.filter(([, value]) => !value)
		.map(([name]) => name);
	if (missing.length > 0) {
		skip(`Set ${missing.join(', ')}. See "Live happy path" in app/README.md.`);
	}

	const reachable = await fetch(`${API}/api/v1/health/live`)
		.then((response) => response.ok)
		.catch(() => false);
	if (!reachable) skip(`The backend is not answering at ${API}. See app/README.md.`);

	await signIn(page, email!, password!);
	await page.goto('/record');

	// The player's own code comes from the backend, which created the player when the email was
	// verified (backend ADR 0094). The app never creates one on load.
	await expect(page.getByTestId('chip')).toBeVisible();

	await page.getByText('Singles', { exact: true }).click();
	const field = page.getByLabel('Your opponent: name or OPEN Code');
	await field.fill(opponent!);
	await field.blur();
	// Three games, each won 11 to 0-9, give 1000 score lines, picked from the time of day, so each
	// run's match can be told from the others in the list.
	const now = new Date();
	const tick = (now.getHours() * 3600 + now.getMinutes() * 60 + now.getSeconds()) % 1000;
	const losers = String(tick).padStart(3, '0').split('');
	for (const [index, loser] of losers.entries()) {
		const game = index + 1;
		if (game > 1) await page.getByRole('button', { name: 'Add a game' }).click();
		await page.getByLabel(`Game ${game}, your team's points`).fill('11');
		await page.getByLabel(`Game ${game}, opponents' points`).fill(loser);
	}
	await page.getByRole('button', { name: 'Record and confirm score' }).click();

	// A second run on one day asks whether the same two played again, about every match of that day
	// it can name. It can ask again when the backend names another one.
	const yes = page.getByRole('button', { name: 'Yes, we played again' });
	const waiting = page.getByRole('heading', { name: 'Waiting for the other team' });
	await expect(yes.or(waiting)).toBeVisible();
	while (await yes.isVisible()) {
		await yes.click();
		await expect(yes.or(waiting)).toBeVisible();
	}
	await expect(page).toHaveURL(MATCH_URL);
	const code = MATCH_URL.exec(page.url())![1];
	await expect(waiting).toBeVisible();

	await page.goto('/matches');
	await expect(page.locator(`a[href$="/matches/${code}"]`)).toBeVisible();
});
