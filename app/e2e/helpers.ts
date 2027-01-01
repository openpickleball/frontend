import AxeBuilder from '@axe-core/playwright';
import { expect, type Locator, type Page } from '@playwright/test';
import { MOCK_PASSWORD, MOCK_TOTP_CODE, PLAYERS, VERIFIED_EMAIL } from '../src/lib/mocks/fixtures';

/**
 * Waits until the browser has worked out a new frame, with its `ResizeObserver` calls. Use it before
 * reading a place that such a call can still change. The first call of a new `IntersectionObserver`
 * comes only after such a frame. `requestAnimationFrame` can't tell: Playwright's clock replaces it
 * with a timer, which can fire with no frame drawn (frontend#1018). The page can change again
 * between the frame and that call, so one reading right after it can still be too early.
 */
export const nextFrame = (page: Page) =>
	page.evaluate(
		() =>
			new Promise<void>((resolve) => {
				const frame = new IntersectionObserver(() => {
					frame.disconnect();
					resolve();
				});
				frame.observe(document.documentElement);
			})
	);

/** Simple Home's code can't load from here on, as after a deploy (frontend#993). */
export const blockSimpleHome = (page: Page) =>
	page.context().route('**/_app/immutable/**/*.js', async (route) => {
		const answer = await route.fetch();
		const code = await answer.text();
		if (code.includes('Finish the match you started')) await route.abort();
		else await route.fulfill({ response: answer, body: code });
	});

/** The page says that it is hidden, so the offline queue tries nothing by itself (frontend#1060). */
export const onlyByButton = (page: Page) =>
	page.evaluate(() =>
		Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' })
	);

/** Fill in and submit the sign-in form, which must already be open. */
export async function submitSignIn(page: Page, email: string, password: string) {
	// Exact: the pending verification notice is named by its title, which also says "email".
	await page.getByLabel('Email', { exact: true }).fill(email);
	await page.getByLabel('Password', { exact: true }).fill(password);
	await page.getByRole('button', { name: 'Sign in', exact: true }).click();
}

export type SignupOptions = {
	/** The birth year typed in. Defaults to 1990. */
	birthYear?: string;
	firstName?: string;
	lastName?: string;
	/** Text typed into City. Leave out to keep City empty. */
	city?: string;
	/** The suggestion to choose once `city` is typed, for example "Riverbend, Ohio, United States". */
	cityOption?: string;
};

/** Fill screen 1 of the sign-up form and go on to screen 2, which must already be open. */
export async function fillSignupAccount(page: Page, email: string, password: string) {
	await page.getByLabel('Email', { exact: true }).fill(email);
	await page.getByLabel('Password', { exact: true }).fill(password);
	await page.getByLabel('Confirm password').fill(password);
	await page.getByRole('button', { name: 'Continue' }).click();
	await expect(page.getByRole('heading', { level: 1, name: 'About you' })).toBeVisible();
}

/** Type the birth month (June) and year on screen 2 and press the age Continue. Does not wait. */
export async function submitAgeCheck(page: Page, birthYear = '1990') {
	await page.getByLabel('Month').selectOption('6');
	await page.getByLabel('Year').fill(birthYear);
	await page.getByRole('button', { name: 'Continue' }).click();
}

/**
 * Fill in the sign-up form, which must already be open, as a made-up player born in June would.
 * Goes through both screens and the age check, then fills the details and ticks both agreements.
 * Does not press Create account.
 */
export async function fillSignup(
	page: Page,
	email: string,
	password: string,
	{
		birthYear = '1990',
		firstName = 'Avery',
		lastName = 'Nightjar',
		city,
		cityOption
	}: SignupOptions = {}
) {
	await fillSignupAccount(page, email, password);
	await submitAgeCheck(page, birthYear);
	// The Change link replaces the age Continue once the check has passed.
	await expect(page.getByRole('button', { name: 'Change' })).toBeVisible();
	await fillSignupDetails(page, { firstName, lastName, city, cityOption });
}

/** Fill the details under the age check, which must have passed, and tick both agreements. */
export async function fillSignupDetails(
	page: Page,
	{ firstName = 'Avery', lastName = 'Nightjar', city, cityOption }: SignupOptions = {}
) {
	await expect(page.getByRole('radio', { name: 'Woman' })).toBeEnabled();
	await page.getByRole('radio', { name: 'Woman' }).click();
	await page.getByLabel('First name').fill(firstName);
	await page.getByLabel('Last name').fill(lastName);
	if (city !== undefined) {
		await page.getByRole('combobox', { name: 'City (optional)' }).fill(city);
		if (cityOption !== undefined) await page.getByRole('option', { name: cityOption }).click();
	}
	await page.getByLabel(/I agree to the Terms of Service/).check();
	await page.getByLabel(/I agree to the Privacy Policy/).check();
}

/** Open the sign-in page and sign in. Resolves once the player has landed on home. */
export async function signIn(page: Page, email: string, password: string) {
	await page.goto('/account/login');
	await submitSignIn(page, email, password);
	await skipPasskeyStep(page);
	await expect(page).toHaveURL(/\/$/);
}

/**
 * After a password sign-in the sign-in page may show the passkey step (frontend#475): press Not
 * now, so the test goes on to where the sign-in was going. Does nothing when the page leaves
 * Sign in without the step, as for an account that has a passkey.
 */
export async function skipPasskeyStep(page: Page) {
	const notNow = page.getByRole('button', { name: 'Not now' });
	const left = page.waitForURL((url) => !url.pathname.startsWith('/account/login'));
	await Promise.race([notNow.waitFor(), left]);
	if (await notNow.isVisible()) await notNow.click();
}

/** The nav on screen: the tab bar below 1024px, the side nav from 1024px. */
export function mainNav(page: Page) {
	return page.getByRole('navigation', { name: 'Main' }).filter({ visible: true });
}

/** Below 1024px (the `lg` step) the tab bar is the nav, with the Account tab at its end. */
export function isPhone(page: Page) {
	return (page.viewportSize()?.width ?? 0) < 1024;
}

/** The nav pages: tabs below 1024px, side nav entries from 1024px. Settings is in the account menu. */
type NavPage = 'Home' | 'Record a match' | 'Organize' | 'Players';
type AccountPage = 'Settings';

/** The account button in the side nav foot (from 1024px) or the Account tab (below). */
export function accountButton(page: Page) {
	return isPhone(page)
		? mainNav(page).getByRole('button', { name: 'Account' })
		: page.getByTestId('account-button');
}

/** What the account button opens: a menu from 1024px, a sheet below. */
export function accountMenu(page: Page) {
	return isPhone(page)
		? page.getByRole('dialog').filter({ has: page.getByRole('link', { name: 'Settings' }) })
		: page.getByRole('menu');
}

/** Open the account menu (or sheet), and return it. */
export async function openAccountMenu(page: Page) {
	await accountButton(page).click();
	const menu = accountMenu(page);
	await expect(menu).toBeVisible();
	return menu;
}

/** A row of the account menu or sheet. Settings is a link, the rest buttons. */
export function accountRow(page: Page, name: AccountPage | 'Send feedback' | 'Sign out') {
	const menu = accountMenu(page);
	if (name === 'Settings') {
		return menu.getByRole(isPhone(page) ? 'link' : 'menuitem', { name, exact: true });
	}
	return menu.getByRole(isPhone(page) ? 'button' : 'menuitem', { name, exact: true });
}

/** The tab bar below 1024px or the side nav from it, where the nav's pages are. */
export async function navLinks(page: Page) {
	return mainNav(page);
}

/** The link a nav page has: the phone's tab says "Record", the side nav "Record a match". */
function navLink(page: Page, name: NavPage) {
	const label = name === 'Record a match' && isPhone(page) ? 'Record' : name;
	return mainNav(page).getByRole('link', { name: label, exact: true });
}

/**
 * Go to a page: one of the nav's (Record a match, Organize, Players), or Settings through the account
 * menu.
 */
export async function openFromNav(page: Page, name: NavPage | AccountPage) {
	if (name === 'Settings') {
		await openAccountMenu(page);
		await accountRow(page, name).click();
		return;
	}
	await navLink(page, name).click();
}

/**
 * Check that the nav marks `name` as the current page. A nav page is the one link with
 * `aria-current`. For Settings, the account button (or tab) looks current, and the menu marks that
 * row and no other. The menu is closed again after.
 */
export async function expectNavCurrent(page: Page, name: NavPage | AccountPage) {
	if (name !== 'Settings') {
		await expect(navLink(page, name)).toHaveAttribute('aria-current', 'page');
		await expect(mainNav(page).locator('[aria-current="page"]')).toHaveCount(1);
		return;
	}
	await expect(accountButton(page)).toHaveAttribute('data-current', 'true');
	await expect(mainNav(page).locator('[aria-current="page"]')).toHaveCount(0);
	const menu = await openAccountMenu(page);
	await expect(menu.locator('[aria-current="page"]')).toHaveCount(1);
	await expect(accountRow(page, name)).toHaveAttribute('aria-current', 'page');
	await page.keyboard.press('Escape');
	await expect(menu).toHaveCount(0);
}

/** Sign out through the account menu, then wait for the sign-in page. */
export async function signOut(page: Page) {
	await openAccountMenu(page);
	await accountRow(page, 'Sign out').click();
	await expect(page).toHaveURL(/\/account\/login$/);
}

/** Lose the sign-out call, until `back` is called. The mock's service worker answers the rest. A reload forgets it. */
export async function loseSignOut(page: Page) {
	await page.evaluate(() => {
		const real = window.fetch;
		window.fetch = async (input, init) => {
			const method = input instanceof Request ? input.method : init?.method;
			if (method === 'DELETE') throw new TypeError('made-up lost connection');
			return real(input, init);
		};
		addEventListener('made-up-online', () => (window.fetch = real), { once: true });
	});
	return () => page.evaluate(() => dispatchEvent(new Event('made-up-online')));
}

/**
 * A virtual passkey authenticator for this page, as a phone's screen lock would be (Chromium
 * only, through the DevTools protocol). `verified: false` makes every use fail, as a player who
 * cancels the browser's sheet would.
 */
export async function addVirtualAuthenticator(page: Page, { verified = true } = {}) {
	const cdp = await page.context().newCDPSession(page);
	await cdp.send('WebAuthn.enable');
	const { authenticatorId } = await cdp.send('WebAuthn.addVirtualAuthenticator', {
		options: {
			protocol: 'ctap2',
			transport: 'internal',
			hasResidentKey: true,
			hasUserVerification: true,
			isUserVerified: verified,
			automaticPresenceSimulation: true
		}
	});
	return {
		/** The player's fingerprint or face check passes, or fails as a cancel would. */
		verify: (isUserVerified: boolean) =>
			cdp.send('WebAuthn.setUserVerified', { authenticatorId, isUserVerified }),
		credentials: async () =>
			(await cdp.send('WebAuthn.getCredentials', { authenticatorId })).credentials
	};
}

/** Go to `path` by a client-side navigation, as a click on a link would, with no page load. */
export async function clientNav(page: Page, path: string) {
	await page.evaluate((href) => {
		const link = document.createElement('a');
		link.href = href;
		link.textContent = 'client nav';
		document.body.append(link);
		link.click();
		link.remove();
	}, path);
}

/**
 * Do `action` and wait for the player settings save it sends to answer. A switch moves before its
 * save answers, so a reload without this wait can drop the change.
 */
export async function savePlayer(page: Page, action: () => Promise<void>) {
	const [response] = await Promise.all([
		page.waitForResponse(
			(response) =>
				response.request().method() === 'PATCH' &&
				new URL(response.url()).pathname === '/api/v1/me/player'
		),
		action()
	]);
	expect(response.status()).toBe(200);
}

/**
 * Wait until the Emails section on Settings has loaded, for an account with a player. Call it before
 * a check that reads Settings once, such as an axe scan or a measurement, or the check can run
 * while the section still says that it is loading.
 */
export async function emailsLoaded(page: Page) {
	await expect(page.getByRole('switch', { name: /^Email me when/ })).toHaveCount(2);
}

/** The same for an account with no player, whose Emails section goes once the read has answered. */
export async function emailsLeftOut(page: Page) {
	await expect(page.getByRole('heading', { level: 1, name: 'Settings' })).toBeVisible();
	await expect(page.getByRole('region', { name: 'Emails' })).toHaveCount(0);
}

export type SignInWithCodeOptions = {
	/** The code typed at the two-factor step. Defaults to the mock's current code. */
	code?: string;
	/** Go to the sign-in page first. Pass false when the page is already open, for example after a mock was turned on there. */
	open?: boolean;
};

/**
 * Sign in with the password and the two-factor code from the app, then wait for home. The account
 * must already have two-factor turned on.
 */
export async function signInWithCode(
	page: Page,
	email: string,
	{ code = MOCK_TOTP_CODE, open = true }: SignInWithCodeOptions = {}
) {
	if (open) await page.goto('/account/login');
	await submitSignIn(page, email, MOCK_PASSWORD);
	await page.getByLabel('Code from your app').fill(code);
	await page.getByRole('button', { name: 'Continue' }).click();
	await expect(page).toHaveURL(/\/$/);
}

export type TabToOptions = {
	/** The most Tab presses to try. Defaults to 30. */
	max?: number;
	/** Look at the focus before the first press, so a target that is already focused takes no Tab. */
	checkFirst?: boolean;
};

/** Press Tab until `target` has focus, then check that it does. Fails after `max` presses. */
export async function tabTo(
	page: Page,
	target: Locator,
	{ max = 30, checkFirst = false }: TabToOptions = {}
) {
	const focused = () => target.evaluate((el) => el === document.activeElement);
	for (let i = 0; i < max; i++) {
		if (checkFirst && (await focused())) break;
		await page.keyboard.press('Tab');
		if (!checkFirst && (await focused())) break;
	}
	await expect(target).toBeFocused();
}

export type AxeOptions = {
	/** Scan only inside this selector. Leave out to scan the whole page. */
	include?: string;
	/**
	 * What to wait for before scanning, because axe reads colors mid fade-in.
	 * - `none` (the default): scan at once.
	 * - `running`: wait until no animation is running (a paused or finished one is fine).
	 * - `finite`: wait until every animation that can end has finished. A spinner never ends, so
	 *   it is left out.
	 */
	settle?: 'none' | 'running' | 'finite';
};

/** Check that the page has no WCAG 2.1 AA violation. */
export async function expectNoAxeViolations(
	page: Page,
	{ include, settle = 'none' }: AxeOptions = {}
) {
	if (settle === 'running') {
		await page.waitForFunction(() =>
			document.getAnimations().every((animation) => animation.playState !== 'running')
		);
	} else if (settle === 'finite') {
		await page.waitForFunction(() =>
			document
				.getAnimations()
				.filter((one) => one.effect?.getComputedTiming().iterations !== Infinity)
				.every((one) => one.playState === 'finished' || one.playState === 'idle')
		);
	}
	let axe = new AxeBuilder({ page });
	if (include !== undefined) axe = axe.include(include);
	const { violations } = await axe.withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
	expect(violations).toEqual([]);
}

/**
 * Check that the page does not scroll sideways. By default the page may not be wider than its
 * client area (so a scrollbar counts). With `against: 'viewport'` it may not be wider than the
 * viewport.
 */
export async function expectNoSidewaysScroll(
	page: Page,
	{ against = 'client' }: { against?: 'client' | 'viewport' } = {}
) {
	if (against === 'viewport') {
		const width = await page.evaluate(() => document.documentElement.scrollWidth);
		expect(width).toBeLessThanOrEqual(page.viewportSize()?.width ?? 0);
		return;
	}
	const overflow = await page.evaluate(
		() => document.documentElement.scrollWidth - document.documentElement.clientWidth
	);
	expect(overflow).toBeLessThanOrEqual(0);
}

/** A made-up answer of allauth's `dummy` provider, which the mocks and this build know. */
export const DUMMY_ANSWER = {
	provider: 'dummy',
	uid: 'made-up-uid',
	email: 'new.player@example.com',
	verified: true
};

/**
 * Wait until the mocks are set up and their worker controls this page. `__openMock` is there before
 * the worker starts. A test that leaves in between opens a page that has a registered worker but no
 * controller, and MSW reloads such a page, under whatever the test does next.
 */
async function mocksReady(page: Page) {
	await page.waitForFunction(
		() => window.__openMock !== undefined && navigator.serviceWorker.controller !== null
	);
}

/** Google, as the backend's config names it once it is on (frontend#766). */
export const GOOGLE = { id: 'google', name: 'Google' };

/** Turn a provider on in the mocks (frontend#765), `dummy` when none is named. None is on before. */
export async function turnOnProvider(page: Page, provider = { id: 'dummy', name: 'Dummy' }) {
	if (page.url() === 'about:blank') await page.goto('/account/login');
	await mocksReady(page);
	await page.evaluate(
		(on) =>
			window.__openMock!.edit((state) => {
				state.providers = [on];
			}),
		provider
	);
}

/** Do to the mocks' session what the provider's answer does. Gives the `error` it ends with. */
export async function answerProvider(
	page: Page,
	answer: Partial<typeof DUMMY_ANSWER> = {},
	process: 'login' | 'connect' = 'login'
) {
	await mocksReady(page);
	return page.evaluate(([given, way]) => window.__openMock!.answerProvider(given, way), [
		{ ...DUMMY_ANSWER, ...answer },
		process
	] as const);
}

/** The screens a sign-in with a provider adds, each opened from nothing. */
export const PROVIDER_SCREENS: { name: string; open: (page: Page) => Promise<void> }[] = [
	{
		name: 'Sign in with a provider button',
		open: async (page) => {
			await turnOnProvider(page);
			await page.goto('/account/login');
			await expect(page.getByRole('button', { name: 'Continue with Dummy' })).toBeVisible();
		}
	},
	{
		name: 'Finish creating your account',
		open: async (page) => {
			await turnOnProvider(page);
			await answerProvider(page, { verified: false });
			await page.goto('/account/provider/callback');
			await expect(page.getByLabel('Email', { exact: true })).toHaveValue(DUMMY_ANSWER.email);
			await submitAgeCheck(page);
			await expect(page.getByRole('radio', { name: 'Woman' })).toBeEnabled();
		}
	},
	{
		name: 'Check your email after a provider',
		open: async (page) => {
			await PROVIDER_SCREENS[1].open(page);
			await fillSignupDetails(page);
			await page.getByRole('button', { name: 'Create account' }).click();
			await expect(page.getByText(/Sign in the same way again/)).toBeVisible();
		}
	},
	{
		name: 'a sign-in that ended in an error',
		open: async (page) => {
			await page.goto('/account/provider/callback?error=connected_other&error_process=connect');
			await expect(page.getByText(/already connected to another OPEN account/)).toBeVisible();
		}
	},
	{
		name: 'Password and security with a sign-in account and no password',
		open: async (page) => {
			await turnOnProvider(page);
			await answerProvider(page);
			await page.goto('/account/provider/callback');
			await submitAgeCheck(page);
			await fillSignupDetails(page);
			await page.getByRole('button', { name: 'Create account' }).click();
			await expect(page).toHaveURL(/\/$/);
			await page.goto('/profile/security');
			await expect(page.getByRole('heading', { name: 'Set a password' })).toBeVisible();
			await expect(page.getByText(/You can't disconnect it/)).toBeVisible();
		}
	},
	{
		name: 'Password and security with a sign-in account to connect',
		open: async (page) => {
			await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
			await turnOnProvider(page);
			await page.goto('/profile/security');
			await expect(page.getByRole('button', { name: 'Connect Dummy' })).toBeVisible();
		}
	},
	{
		name: 'Sign in with the Google button',
		open: async (page) => {
			await turnOnProvider(page, GOOGLE);
			await page.goto('/account/login');
			await expect(page.getByRole('button', { name: 'Continue with Google' })).toBeVisible();
		}
	}
];

/** Give a player an estimated rating in the mocks (frontend#982). Load the page again after it. */
export async function giveEstimate(page: Page, code: string, estimate: string) {
	await mocksReady(page);
	await page.evaluate(
		([who, value]) =>
			window.__openMock!.edit((state) => {
				const player = state.players.find((one) => one.code === who)!;
				player.estimatedRating = value;
				player.estimatedRatingGivenAt = '2026-12-01T12:00:00.000Z';
			}),
		[code, estimate]
	);
}

/** The screens with a player's own estimated rating, each opened from nothing. */
export const ESTIMATE_SCREENS: { name: string; open: (page: Page) => Promise<void> }[] = [
	{
		name: 'Sign-up with a wrong estimated rating',
		open: async (page) => {
			await page.goto('/account/signup');
			await fillSignup(page, 'estimate.wrong@example.com', 'a-long-enough-pass');
			const box = page.getByLabel('What is your estimated rating? (optional)');
			await box.fill('3,5');
			await page.getByRole('button', { name: 'Create account' }).click();
			await expect(page.getByText('Use a point for decimals, not a comma.')).toBeVisible();
			await expect(box).toBeFocused();
		}
	},
	{
		name: 'Profile details with an estimated rating',
		open: async (page) => {
			await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
			await giveEstimate(page, PLAYERS.find((p) => p.key === 'tamsin')!.code, '3.50');
			await page.goto('/profile/details');
			await expect(page.getByTestId('profile-estimate')).toContainText('3.50');
		}
	},
	{
		name: 'Remove your estimated rating',
		open: async (page) => {
			await ESTIMATE_SCREENS[1].open(page);
			await page.getByRole('button', { name: 'Remove your estimated rating' }).click();
			await expect(page.getByRole('alertdialog')).toBeVisible();
		}
	}
];
