import type { Page } from '@playwright/test';
import {
	GRANTED_CLUB,
	MOCK_PASSWORD,
	PLAYERS,
	VERIFIED_EMAIL,
	WARDEN_EMAIL
} from '../src/lib/mocks/fixtures';
import { expect, test } from './fixtures';
import { openFromNav, signIn, signInWithCode, signOut } from './helpers';

// Back or Forward pressed while a page sends the player on to another address (frontend#965). Six
// pages do so once they have read whose page it is. The order is forced, not timed: the read of the
// player and the app's code files are held. A club's own address (frontend#993) sends its admins on
// too, but it reads their clubs before it shows, so a press comes while the page still starts. Runs
// against PUBLIC_API_MOCK=all, signed in as Tamsin Vale (player@example.com), or as
// warden@example.com for the club. Made-up players and clubs.

const codeOf = (key: string) => PLAYERS.find((player) => player.key === key)!.code;
const yours = `/players/${codeOf('tamsin')}`;
const theirs = `/players/${codeOf('oren')}`;

const PAGES = [
	{ name: 'Check your chance', from: `${theirs}/insights/chance`, to: `${theirs}/insights` },
	{ name: 'Find even teams', from: `${theirs}/insights/chance/teams`, to: `${theirs}/insights` },
	{ name: 'Season recap', from: `${theirs}/insights/recap`, to: `${theirs}/insights` },
	{ name: "another player's matches", from: `${theirs}/matches`, to: theirs },
	{ name: 'Compare with yourself', from: `${yours}/compare`, to: `${yours}/insights` },
	{ name: 'Matches at its old address', from: '/matches', to: `${yours}/matches` }
];

type Held = { reads: number; answered: number; letReadsGo: () => void };
type HeldWindow = { held: Held };
const HOLD = 'e2e-hold';

test.beforeEach(async ({ page }) => {
	// With a path at HOLD in sessionStorage, a read of exactly that path waits until `letReadsGo`.
	await page.addInitScript((key) => {
		const held: Held = { reads: 0, answered: 0, letReadsGo: () => {} };
		(window as unknown as HeldWindow).held = held;
		const go = new Promise<void>((resolve) => (held.letReadsGo = resolve));
		const real = window.fetch;
		window.fetch = async (input, init) => {
			const url = new URL(input instanceof Request ? input.url : String(input), location.href);
			if (url.pathname !== sessionStorage.getItem(key)) return real(input, init);
			held.reads++;
			await go;
			const answer = await real(input, init);
			await answer.clone().text();
			held.answered++;
			return answer;
		};
	}, HOLD);
	await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
});

const holdReads = (page: Page, path = '/api/v1/me/player') =>
	page.evaluate(([key, held]) => sessionStorage.setItem(key, held), [HOLD, path]);
const readHeld = (page: Page) =>
	page.waitForFunction(() => (window as unknown as HeldWindow).held.reads > 0);

const rankings = (page: Page) =>
	page.getByRole('list', { name: 'Doubles rankings · Everywhere' }).getByRole('listitem');

/** Players shows at its own address. Both in one check, so a failure names the page that shows. */
async function expectPlayers(page: Page) {
	const showing = async () => ({
		address: new URL(page.url()).pathname,
		rankings: await rankings(page).count()
	});
	await expect.poll(showing).toEqual({ address: '/players', rankings: 25 });
}

/** Players, then an entry opened in the app that has the address `from`, not loaded yet. */
async function playersThen(page: Page, from: string) {
	await page.goto('/players');
	await expectPlayers(page);
	await rankings(page).first().click();
	await expect(page).toHaveURL(/\/players\/P-/);
	await expect(page.locator('h1#player-title')).not.toHaveText('Player');
	await page.evaluate((address) => history.replaceState(history.state, '', address), from);
}

/** Holds every code file of the app from now on. */
async function holdCode(page: Page) {
	let letGo = () => {};
	const go = new Promise<void>((resolve) => (letGo = resolve));
	let ask = () => {};
	const asked = new Promise<void>((resolve) => (ask = resolve));
	await page.context().route('**/_app/immutable/**', async (route) => {
		ask();
		await go;
		await route.continue();
	});
	return { asked, letGo };
}

/** Lets the read go, and comes back once the page has had the time to act on its answer. */
async function answerAndAct(page: Page) {
	await page.evaluate(async () => {
		const { held } = window as unknown as HeldWindow;
		held.letReadsGo();
		const frame = () => new Promise((resolve) => requestAnimationFrame(resolve));
		while (held.answered < held.reads) await frame();
		// The app takes the answer in microtasks and an effect. Three frames, each with a task
		// after it, are well past those.
		for (let i = 0; i < 3; i++) {
			await frame();
			await new Promise((resolve) => setTimeout(resolve));
		}
	});
}

for (const { name, from, to } of PAGES) {
	test(`Back wins while the page sends the player on: ${name}`, async ({ page }) => {
		await playersThen(page, from);
		await holdReads(page);
		await page.reload();
		await readHeld(page);
		await expect(page).toHaveURL(from);

		const code = await holdCode(page);
		await page.goBack({ waitUntil: 'commit' });
		await code.asked;
		await answerAndAct(page);
		code.letGo();
		await expectPlayers(page);

		// No entry is lost: the address is still there, and still sends the player on.
		await page.goForward();
		await expect(page).toHaveURL(to);
		await page.goBack();
		await expectPlayers(page);
	});

	test(`With no press the page replaces its own entry: ${name}`, async ({ page }) => {
		await playersThen(page, from);
		const entries = await page.evaluate(() => history.length);
		await page.reload();
		await expect(page).toHaveURL(to);
		expect(await page.evaluate(() => history.length)).toBe(entries);
		await page.goBack();
		await expectPlayers(page);
	});
}

test('Forward wins while the page sends the player on', async ({ page }) => {
	const { from, to } = PAGES[0];
	// The entry of the address comes first here, then Players.
	await page.goto(theirs);
	await expect(page.locator('h1#player-title')).not.toHaveText('Player');
	await page.getByRole('navigation', { name: 'Breadcrumb' }).getByText('Players').click();
	await expectPlayers(page);
	await page.goBack();
	await expect(page).toHaveURL(theirs);
	await page.evaluate((address) => history.replaceState(history.state, '', address), from);
	await holdReads(page);
	await page.reload();
	await readHeld(page);
	await expect(page).toHaveURL(from);

	const code = await holdCode(page);
	await page.goForward({ waitUntil: 'commit' });
	await code.asked;
	await answerAndAct(page);
	code.letGo();
	await expectPlayers(page);

	await page.goBack();
	await expect(page).toHaveURL(to);
	await page.goForward();
	await expectPlayers(page);
});

test.describe("a club's own address", () => {
	const from = `/clubs/${GRANTED_CLUB}`;
	const to = `${from}/manage`;

	test.beforeEach(async ({ page }) => {
		await signOut(page);
		await signInWithCode(page, WARDEN_EMAIL);
	});

	const expectManage = async (page: Page) => {
		await expect(page).toHaveURL(to);
		await expect(page.getByRole('button', { name: 'Edit', exact: true })).toBeVisible();
	};

	test('Back wins while the clubs are read', async ({ page }) => {
		await playersThen(page, from);
		const entries = await page.evaluate(() => history.length);
		await holdReads(page, '/api/v1/clubs');
		await page.reload();
		await readHeld(page);
		await expect(page).toHaveURL(from);

		await page.goBack({ waitUntil: 'commit' });
		await answerAndAct(page);
		await expectPlayers(page);

		// No entry is lost or added: the address is still there, and still sends the admin on.
		await page.goForward();
		await expectManage(page);
		expect(await page.evaluate(() => history.length)).toBe(entries);
		await page.goBack();
		await expectPlayers(page);
	});

	test('Forward wins while the clubs are read', async ({ page }) => {
		// The entry of the address comes first here, then Players.
		await page.goto('/settings');
		await openFromNav(page, 'Players');
		await expectPlayers(page);
		await page.goBack();
		await expect(page).toHaveURL('/settings');
		await page.evaluate((address) => history.replaceState(history.state, '', address), from);
		await holdReads(page, '/api/v1/clubs');
		await page.reload();
		await readHeld(page);
		await expect(page).toHaveURL(from);

		await page.goForward({ waitUntil: 'commit' });
		await answerAndAct(page);
		await expectPlayers(page);

		await page.goBack();
		await expectManage(page);
		await page.goForward();
		await expectPlayers(page);
	});

	test('With no press an admin goes on in place of its entry', async ({ page }) => {
		await playersThen(page, from);
		const entries = await page.evaluate(() => history.length);
		await page.reload();
		await expectManage(page);
		expect(await page.evaluate(() => history.length)).toBe(entries);
		await page.goBack();
		await expectPlayers(page);
	});
});
