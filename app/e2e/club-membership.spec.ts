import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import {
	CARETAKER_EMAIL,
	CLUBS,
	GRANTED_CLUB,
	MINOR_PLAYER,
	MOCK_PASSWORD,
	TARNWICK_CLUB,
	VERIFIED_EMAIL,
	WARDEN_EMAIL
} from '../src/lib/mocks/fixtures';
import { buildCode } from '../src/lib/domain/codes';
import { setClubs, setPrivacy } from './club-members';
import {
	expectNoAxeViolations,
	expectNoSidewaysScroll,
	signIn,
	signInWithCode,
	tabTo
} from './helpers';

// Join, leave and the home club on a club's page (frontend#993). Runs against PUBLIC_API_MOCK=all,
// mostly as Tamsin Vale (player@example.com). Made-up clubs and players only.

const CLUB = `/clubs/${GRANTED_CLUB}`;
const NAME = 'Juniper Court Club';
const OTHER_NAME = 'Tarnwick Paddle Club';

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const join = (page: Page) => button(page, `Join ${NAME}`);
const leave = (page: Page) => button(page, `Leave ${NAME}`);
const setHome = (page: Page) => button(page, `Set as home club (${NAME})`);
const removeHome = (page: Page) => button(page, `Remove as home club (${NAME})`);
const dialog = (page: Page) => page.getByRole('alertdialog');
const said = (page: Page) => page.getByTestId('membership-status');
const names = (page: Page) =>
	page.getByRole('region', { name: 'Members' }).getByRole('listitem').getByRole('link');

const open = async (page: Page, path = CLUB) => {
	await page.goto(path);
	await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
	await expect(page.getByTestId('membership-status')).toBeAttached();
};

/** Every change of the clubs or the player that the app sends. */
function changes(page: Page): string[] {
	const sent: string[] = [];
	page.on('request', (request) => {
		const { pathname } = new URL(request.url());
		if (request.method() === 'GET') return;
		if (!/\/(membership|me\/player)$/.test(pathname)) return;
		sent.push(`${request.method()} ${pathname}`);
	});
	return sent;
}

/** What the mock's backend says about the club now. */
const backend = (page: Page) =>
	page.evaluate(async (path) => {
		const get = async (address: string) => (await fetch(`/api/v1${address}`)).json();
		const [club, list] = await Promise.all([get(path), get(`${path}/members`)]);
		return {
			member: club.is_member as boolean,
			count: club.member_count as number,
			names: list.items.map((item: { display_name: string }) => item.display_name) as string[]
		};
	}, CLUB);

/** The page shows exactly what the backend says. */
async function expectAsBackend(page: Page) {
	const now = await backend(page);
	await expect(now.member ? leave(page) : join(page)).toBeVisible();
	await expect(now.member ? join(page) : leave(page)).toHaveCount(0);
	await expect(page.getByText(`${now.count} members`, { exact: true })).toBeVisible();
	await expect(names(page)).toHaveCount(now.names.length);
	for (const [index, name] of now.names.entries()) {
		await expect(names(page).nth(index)).toContainText(name);
	}
	return now;
}

test('joins and leaves with the keyboard, and shows what the backend has each time', async ({
	page
}) => {
	const sent = changes(page);
	await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
	await open(page);
	const before = await expectAsBackend(page);
	await tabTo(page, join(page));
	await page.keyboard.press('Enter');
	await expect(dialog(page)).toContainText(
		"Every signed-in player can see your name in the club's list of members."
	);
	await expect(dialog(page)).toContainText('Nobody at the club approves new members.');
	await tabTo(page, dialog(page).getByRole('button', { name: 'Join' }), { checkFirst: true });
	await page.keyboard.press('Enter');
	await expect(leave(page)).toBeFocused();
	await expect(said(page)).toHaveText(`You joined ${NAME}.`);
	const joined = await expectAsBackend(page);
	expect(joined.count).toBe(before.count + 1);
	await expect(names(page).filter({ hasText: 'You' })).toHaveCount(1);

	await page.keyboard.press('Enter');
	await expect(dialog(page)).toContainText('You can join again at any time.');
	await dialog(page).getByRole('button', { name: 'Leave' }).click();
	await expect(join(page)).toBeFocused();
	await expect(said(page)).toHaveText(`You left ${NAME}.`);
	expect(await expectAsBackend(page)).toEqual(before);
	expect(sent).toEqual([`PUT /api/v1${CLUB}/membership`, `DELETE /api/v1${CLUB}/membership`]);
});

test('sets, replaces, removes and leaves a home club', async ({ page }) => {
	const sent = changes(page);
	await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
	await setClubs(page, [GRANTED_CLUB, TARNWICK_CLUB], TARNWICK_CLUB);
	await open(page);
	await setHome(page).click();
	await expect(dialog(page)).toContainText(`It replaces ${OTHER_NAME}. You stay a member of both.`);
	expect(sent).toEqual([]);
	await dialog(page).getByRole('button', { name: 'Set as home club' }).click();
	await expect(removeHome(page)).toBeFocused();
	await expect(said(page)).toHaveText(`${NAME} is your home club.`);
	await removeHome(page).click();
	await expect(setHome(page)).toBeFocused();
	await expect(said(page)).toHaveText('You have no home club now.');
	await setHome(page).click();
	await expect(removeHome(page)).toBeVisible();
	expect(sent).toEqual(Array(3).fill('PATCH /api/v1/me/player'));
	await leave(page).click();
	await expect(dialog(page)).toContainText("It's your home club, so you'll have no home club.");
	await dialog(page).getByRole('button', { name: 'Leave' }).click();
	await expect(join(page)).toBeFocused();
	await expect(removeHome(page)).toHaveCount(0);
	// Still in the other one.
	await open(page, `/clubs/${TARNWICK_CLUB}`);
	await expect(button(page, `Set as home club (${OTHER_NAME})`)).toBeVisible();
});

test('says at the limit that one has to go first', async ({ page }) => {
	await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
	const more = Array.from({ length: 10 }, (_, i) => ({
		code: buildCode('club', `FX0000${i}`),
		name: `Made-up Club ${i}`,
		city: '',
		region: ''
	}));
	await page.evaluate(
		(clubs) => window.__openMock!.edit((state) => void (state.clubs = clubs)),
		[...structuredClone([...CLUBS]), ...more]
	);
	await setClubs(
		page,
		more.map((club) => club.code)
	);
	await open(page);
	await join(page).click();
	await dialog(page).getByRole('button', { name: 'Join' }).click();
	await expect(dialog(page).getByRole('alert')).toHaveText(
		"You're in 10 clubs, the most a player can be in. Leave one to join this one."
	);
	await page.keyboard.press('Escape');
	await expect(join(page)).toBeFocused();
});

for (const [who, change, before, after] of [
	[
		'whose clubs are hidden',
		{ club: 'private' },
		"Your clubs are hidden, so you won't be in the club's list of members or its matches.",
		"You're a member. Your clubs are hidden, so you're not in the club's list of members."
	],
	[
		'who is not in player search',
		{ search: 'private' },
		"You're not in player search, so you won't be in the club's list of members.",
		"You're a member. You're not in player search, so you're not in the club's list of members."
	]
] as const) {
	test(`tells a player ${who} why they are not in the list`, async ({ page }) => {
		await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
		await setPrivacy(page, change);
		await open(page);
		const { count } = await backend(page);
		await join(page).click();
		await expect(dialog(page)).toContainText(before);
		await dialog(page).getByRole('button', { name: 'Join' }).click();
		await expect(leave(page)).toBeFocused();
		await expect(page.getByText(after)).toBeVisible();
		const now = await expectAsBackend(page);
		expect(now.count).toBe(count);
	});
}

test('asks again when another tab turned the setting on meanwhile', async ({ page }) => {
	await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
	await setPrivacy(page, { club: 'private' });
	await open(page);
	const sent = changes(page);
	await join(page).click();
	await expect(dialog(page)).toContainText('Your clubs are hidden');
	await setPrivacy(page, { club: 'signed_in' });
	await dialog(page).getByRole('button', { name: 'Join' }).click();
	await expect(dialog(page)).toContainText(
		"Every signed-in player can see your name in the club's list of members."
	);
	await expect(dialog(page)).not.toContainText('Your clubs are hidden');
	expect(sent).toEqual([]);
	await dialog(page).getByRole('button', { name: 'Join' }).click();
	await expect(leave(page)).toBeFocused();
	expect(sent).toEqual([`PUT /api/v1${CLUB}/membership`]);
	await expectAsBackend(page);
});

test('the link in the dialog opens the setting', async ({ page }) => {
	await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
	await open(page);
	await join(page).click();
	await dialog(page).getByRole('link', { name: 'Change who sees your clubs' }).click();
	await expect(page).toHaveURL('/profile/privacy#privacy-club');
	await expect(page.getByRole('switch', { name: 'Clubs' })).toBeFocused();
});

test('a player aged 13 to 17 can join, and reads that they are not listed', async ({ page }) => {
	await signIn(page, MINOR_PLAYER.accountEmail, MOCK_PASSWORD);
	await open(page, `/clubs/${TARNWICK_CLUB}`);
	await button(page, `Join ${OTHER_NAME}`).click();
	await expect(dialog(page)).toContainText(
		"You won't be in the club's list of members or its matches. You can show your clubs from age 18."
	);
	await dialog(page).getByRole('button', { name: 'Join' }).click();
	await expect(button(page, `Leave ${OTHER_NAME}`)).toBeFocused();
	await expect(page.getByText('No members to show.')).toBeVisible();
	await expect(page.getByText('Your clubs are hidden, so', { exact: false })).toBeVisible();
	await expect(page.getByText('0 members')).toHaveCount(0);
});

test('an account with no player goes to Profile details in place of Join', async ({ page }) => {
	await signIn(page, CARETAKER_EMAIL, MOCK_PASSWORD);
	await open(page);
	await expect(names(page).first()).toBeVisible();
	await expect(join(page)).toHaveCount(0);
	await page.getByRole('link', { name: 'Finish your player profile to join' }).click();
	await expect(page).toHaveURL('/profile/details');
});

/** The next join gets no answer: it is made before that, or not. Then `reads` reads fail too. */
const loseAnswer = (page: Page, made: boolean, reads: number) =>
	page.evaluate(
		([path, made, reads]) => {
			const real = window.fetch;
			let lost = false;
			let left = reads;
			window.fetch = async (input, init) => {
				const request = new Request(input, init);
				const { pathname } = new URL(request.url);
				if (request.method === 'PUT' && !lost) {
					lost = true;
					if (made) await real(request);
					throw new TypeError('Failed to fetch');
				}
				if (lost && left > 0 && pathname === path) {
					left--;
					throw new TypeError('Failed to fetch');
				}
				return real(request);
			};
		},
		[`/api/v1${CLUB}`, made, reads] as const
	);

test('a lost answer: the club decides, and the page says so when it can not', async ({ page }) => {
	await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
	await open(page);
	await loseAnswer(page, false, 0);
	await join(page).click();
	await dialog(page).getByRole('button', { name: 'Join' }).click();
	await expect(dialog(page).getByRole('alert')).toHaveText("That didn't go through. Try again.");
	await dialog(page).getByRole('button', { name: 'Join' }).click();
	await expect(said(page)).toHaveText(`You joined ${NAME}.`);

	await setClubs(page, []);
	await open(page);
	await loseAnswer(page, true, 0);
	await join(page).click();
	await dialog(page).getByRole('button', { name: 'Join' }).click();
	await expect(leave(page)).toBeFocused();
	await expect(said(page)).toHaveText(`You joined ${NAME}.`);

	await setClubs(page, []);
	await open(page);
	await loseAnswer(page, true, 9);
	await join(page).click();
	await dialog(page).getByRole('button', { name: 'Join' }).click();
	await expect(page.getByRole('main').getByRole('alert')).toHaveText(
		"We can't tell if that worked. Reload the page to check."
	);
	await expect(dialog(page)).toHaveCount(0);
	await page.reload();
	await expect(leave(page)).toBeVisible();
});

test('sends nothing for another account that signed in in another tab', async ({ page }) => {
	const sent = changes(page);
	await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
	await open(page);
	await join(page).click();
	await page.evaluate(
		(email) => window.__openMock!.edit((state) => void (state.session!.email = email)),
		'oren@example.com'
	);
	await dialog(page).getByRole('button', { name: 'Join' }).click();
	// The page follows the account that is signed in now, who is a member.
	await expect(leave(page)).toBeVisible();
	await expect(dialog(page)).toHaveCount(0);
	expect(sent).toEqual([]);
});

test('a club that is down has no Join and no home club, and its admin can still leave', async ({
	page
}) => {
	await signInWithCode(page, WARDEN_EMAIL);
	await open(page);
	await join(page).click();
	await dialog(page).getByRole('button', { name: 'Join' }).click();
	await expect(leave(page)).toBeFocused();
	await page.evaluate(
		([clubs, code]) =>
			window.__openMock!.edit((state) => {
				state.clubs = clubs.map((club) => ({ ...club, takenDown: club.code === code }));
			}),
		[structuredClone([...CLUBS]), GRANTED_CLUB] as const
	);
	await open(page);
	await expect(page.getByTestId('club-taken-down')).toBeVisible();
	await expect(setHome(page)).toHaveCount(0);
	await leave(page).click();
	await dialog(page).getByRole('button', { name: 'Leave' }).click();
	await expect(said(page)).toHaveText(`You left ${NAME}.`);
	await expect(leave(page)).toHaveCount(0);
	await expect(join(page)).toHaveCount(0);
});

for (const scheme of ['light', 'dark'] as const) {
	for (const layout of ['standard', 'simple'] as const) {
		test(`a member's page and each dialog fit and pass axe: ${layout}, ${scheme}`, async ({
			page
		}) => {
			await page.emulateMedia({ colorScheme: scheme });
			await page.setViewportSize({ width: 320, height: 700 });
			await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
			if (layout === 'simple') {
				await page.evaluate(() => localStorage.setItem('simple-view', 'on'));
			}
			const check = async () => {
				await expectNoSidewaysScroll(page);
				await expectNoAxeViolations(page, { settle: 'finite' });
			};
			await open(page);
			await join(page).click();
			await expect(dialog(page)).toBeVisible();
			await check();
			await setClubs(page, [GRANTED_CLUB, TARNWICK_CLUB], TARNWICK_CLUB);
			await setPrivacy(page, { club: 'private' });
			await open(page);
			await expect(page.getByText("You're a member.", { exact: false })).toBeVisible();
			await check();
			for (const one of [setHome(page), leave(page)]) {
				await one.click();
				await expect(dialog(page)).toBeVisible();
				await check();
				await page.keyboard.press('Escape');
				await expect(one).toBeFocused();
			}
		});
	}
}
