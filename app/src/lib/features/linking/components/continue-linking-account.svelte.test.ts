/** Who is signed in on the Continue page (frontend#520), signing out there, and not leaving. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { goto } from '$app/navigation';
import { buildCode, type PlayerCode } from '#lib/domain/index.js';
import { loadPage, session } from '#lib/features/auth/index.js';
import { myCode } from '#lib/features/players/index.js';
import ContinueLinking from './continue-linking.svelte';

vi.mock('$app/navigation', () => ({ goto: vi.fn(async () => {}), invalidateAll: vi.fn() }));
vi.mock('#lib/features/auth/page-load.js', () => ({ loadPage: vi.fn() }));
const { logout } = vi.hoisted(() => ({ logout: vi.fn<() => Promise<void>>() }));
vi.mock('#lib/features/auth/services.js', async (importOriginal) => ({
	...(await importOriginal<Record<string, unknown>>()),
	logout
}));

const AUTHORIZE = '/oauth/authorize/?client_id=made-up&state=abc%2B%3D';
const EMAIL = 'player@example.com';
const CODE = buildCode('player', '9HJD3XK') as PlayerCode;
const TO_SIGN_IN = [`/account/login?next=${encodeURIComponent(AUTHORIZE)}`, { replaceState: true }];
const UNSURE = "We couldn't confirm that you're signed out.";

type Screen = Awaited<ReturnType<typeof render>>;
const goOn = (screen: Screen) => screen.getByRole('button', { name: 'Continue', exact: true });
const signOut = (screen: Screen) => screen.getByRole('button', { name: 'Sign out', exact: true });
const press = (locator: ReturnType<typeof goOn>) => (locator.element() as HTMLElement).click();
const open = () => render(ContinueLinking, { authorize: AUTHORIZE });

/** The timers of a few seconds that were set, by id. Other code on the page sets shorter ones. */
function watchTimers() {
	const set = vi.spyOn(window, 'setTimeout');
	const clear = vi.spyOn(window, 'clearTimeout');
	const waiting = () =>
		set.mock.calls.flatMap(([, ms], i) =>
			ms !== undefined && ms >= 3000 && ms <= 10_000 ? [set.mock.results[i].value as number] : []
		);
	return { waiting, clear };
}

beforeEach(() => {
	vi.resetAllMocks();
	logout.mockImplementation(async () => session.apply({ status: 'signed_out' }));
	vi.spyOn(myCode, 'load').mockResolvedValue();
	session.apply({ status: 'signed_in', email: EMAIL });
	myCode.status = 'ready';
	myCode.code = CODE;
	myCode.displayName = 'Tamsin Vale';
});

afterEach(() => {
	vi.useRealTimers();
	vi.restoreAllMocks();
	myCode.reset();
	session.reset();
});

describe('what the page says', () => {
	it('does not promise another page: an app that was allowed before gets its answer at once', async () => {
		const screen = await open();
		await expect
			.element(
				screen.getByText(
					'An app asked to link to your OPEN account. If you allowed it before, you go straight back to it. If not, we ask you first.'
				)
			)
			.toBeVisible();
		expect(screen.container.textContent).not.toContain('Nothing is shared');
	});

	it('names the signed-in player, or the email of an account with no player', async () => {
		const screen = await open();
		await expect.element(screen.getByText('Tamsin Vale')).toBeVisible();
		await expect.element(screen.getByText(CODE)).toBeVisible();
		await expect.element(screen.getByText('Not you?')).toBeVisible();
		myCode.reset();
		myCode.status = 'needs-details';
		await expect.element(screen.getByText(EMAIL)).toBeVisible();
	});

	it('offers Sign out to an account that must set up two-factor too', async () => {
		session.mfaEnrolled = false;
		myCode.status = 'mfa-required';
		const screen = await open();
		await expect.element(screen.getByRole('link', { name: 'Set up two-factor' })).toBeVisible();
		await expect.element(signOut(screen)).toBeVisible();
	});
});

describe('Not you? Sign out', () => {
	it('goes to sign in with the same address, which belongs to no account', async () => {
		const screen = await open();
		press(signOut(screen));
		await vi.waitFor(() => expect(vi.mocked(goto).mock.calls).toEqual([TO_SIGN_IN]));
		expect(loadPage).not.toHaveBeenCalled();
	});

	it('holds Continue meanwhile', async () => {
		logout.mockReturnValue(new Promise(() => {}));
		const screen = await open();
		press(signOut(screen));
		await expect.element(goOn(screen)).toHaveAttribute('aria-disabled', 'true');
		press(goOn(screen));
		expect(loadPage).not.toHaveBeenCalled();
	});

	it('is held while the browser leaves', async () => {
		const screen = await open();
		press(goOn(screen));
		await expect.element(signOut(screen)).toHaveAttribute('aria-disabled', 'true');
		press(signOut(screen));
		expect(logout).not.toHaveBeenCalled();
	});

	it('stays here when it may not have worked, and goes on only once it has', async () => {
		logout.mockImplementation(async () => {
			session.apply({ status: 'signed_out' });
			throw new Error('made-up');
		});
		const screen = await open();
		press(signOut(screen));
		await expect.element(screen.getByText(UNSURE)).toBeVisible();
		await expect
			.element(
				screen.getByText('Check your connection, then try again before you go back to the app.')
			)
			.toBeVisible();
		await vi.waitFor(() => expect(document.activeElement?.textContent).toContain(UNSURE));
		expect(goOn(screen).elements()).toHaveLength(0);
		expect(goto).not.toHaveBeenCalled();
		logout.mockResolvedValue();
		await screen.getByRole('button', { name: 'Try signing out again', exact: true }).click();
		await vi.waitFor(() => expect(vi.mocked(goto).mock.calls).toEqual([TO_SIGN_IN]));
		expect(loadPage).not.toHaveBeenCalled();
	});
});

describe('a browser that stays after Continue', () => {
	it('makes Continue and Sign out work again', async () => {
		const screen = await open();
		vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
		press(goOn(screen));
		await vi.advanceTimersByTimeAsync(2000);
		press(goOn(screen));
		expect(loadPage).toHaveBeenCalledOnce();
		await vi.advanceTimersByTimeAsync(8000);
		vi.useRealTimers();
		await expect.element(goOn(screen)).toHaveAttribute('aria-disabled', 'false');
		await expect.element(signOut(screen)).toHaveAttribute('aria-disabled', 'false');
		// Only a press goes on again.
		expect(loadPage).toHaveBeenCalledOnce();
		press(goOn(screen));
		expect(vi.mocked(loadPage).mock.calls).toEqual([[AUTHORIZE], [AUTHORIZE]]);
	});

	it('leaves no timer behind when the page goes away', async () => {
		const screen = await open();
		const { waiting, clear } = watchTimers();
		press(goOn(screen));
		expect(waiting()).toHaveLength(1);
		await screen.unmount();
		expect(clear).toHaveBeenCalledWith(waiting()[0]);
	});
});
