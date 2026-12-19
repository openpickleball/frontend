/**
 * The consent page (frontend#520) after an answer, and after a sign out that failed. Made-up players
 * and platforms only.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { goto } from '$app/navigation';
import { loadPage, session } from '#lib/features/auth/index.js';
import { myCode } from '#lib/features/players/index.js';
import * as services from '../services.js';
import LinkConsent from './link-consent.svelte';

vi.mock('$app/navigation', () => ({ goto: vi.fn(async () => {}), invalidateAll: vi.fn() }));
vi.mock('#lib/features/auth/page-load.js', () => ({ loadPage: vi.fn() }));
const { logout } = vi.hoisted(() => ({ logout: vi.fn<() => Promise<void>>() }));
vi.mock('#lib/features/auth/services.js', async (importOriginal) => ({
	...(await importOriginal<Record<string, unknown>>()),
	logout
}));
vi.mock('../services.js', () => ({
	getLinkRequest: vi.fn(),
	approveLinkRequest: vi.fn(),
	denyLinkRequest: vi.fn()
}));

const approve = vi.mocked(services.approveLinkRequest);
const deny = vi.mocked(services.denyLinkRequest);

const HANDLE = 'a'.repeat(43);
const BACK = 'https://planner.example/back?code=made-up&state=x';
const UNSAFE = "We can't open the address this app gave us.";
const SENT = 'Your answer was sent.';
const UNSURE = "We couldn't confirm that you're signed out.";
const UNSURE_TEXT = 'Check your connection, then try again before you go back to the app.';

type Screen = Awaited<ReturnType<typeof render>>;
const allow = (screen: Screen) => screen.getByRole('button', { name: 'Allow', exact: true });
const refuse = (screen: Screen) => screen.getByRole('button', { name: "Don't allow" });
const signOut = (screen: Screen) => screen.getByRole('button', { name: 'Sign out', exact: true });
const again = (screen: Screen) =>
	screen.getByRole('button', { name: 'Try signing out again', exact: true });
const press = (locator: ReturnType<typeof allow>) => (locator.element() as HTMLElement).click();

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

async function ready() {
	const screen = await render(LinkConsent, { request: HANDLE });
	await expect.element(allow(screen)).toBeVisible();
	return screen;
}

beforeEach(() => {
	vi.resetAllMocks();
	vi.mocked(services.getLinkRequest).mockResolvedValue({
		application: 'Paddle Planner',
		owner: { kind: 'platform', organizer: null, name: null },
		scopes: [{ scope: 'a', description: 'Made-up description one.' }],
		expires_at: '2026-12-12T12:10:00Z'
	});
	vi.spyOn(myCode, 'load').mockResolvedValue();
	session.apply({ status: 'signed_in', email: 'player@example.com' });
	myCode.status = 'ready';
	myCode.displayName = 'Tamsin Vale';
});

afterEach(() => {
	vi.useRealTimers();
	vi.restoreAllMocks();
	myCode.reset();
	session.reset();
});

describe('opening the address of an answer', () => {
	it('works in a browser with no URL.parse', async () => {
		const parse = Object.getOwnPropertyDescriptor(URL, 'parse')!;
		Reflect.deleteProperty(URL, 'parse');
		try {
			approve.mockResolvedValue(BACK);
			const screen = await ready();
			press(allow(screen));
			await vi.waitFor(() => expect(vi.mocked(loadPage).mock.calls).toEqual([[BACK]]));
		} finally {
			Object.defineProperty(URL, 'parse', parse);
		}
	});

	it('never reads as a failed answer when the browser refuses, so no second one is invited', async () => {
		approve.mockResolvedValue(BACK);
		vi.mocked(loadPage).mockImplementation(() => {
			throw new Error('made-up');
		});
		const screen = await ready();
		press(allow(screen));
		await expect.element(screen.getByText(UNSAFE)).toBeVisible();
		expect(screen.getByRole('button').elements()).toHaveLength(0);
	});
});

describe('a browser that stays after an answer', () => {
	it.each([
		['Allow', allow, approve],
		["Don't allow", refuse, deny]
	])('says the answer to %s was sent, with no button left', async (_, button, call) => {
		call.mockResolvedValue(BACK);
		const screen = await ready();
		vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
		press(button(screen));
		await vi.waitFor(() => expect(loadPage).toHaveBeenCalledOnce());
		await vi.advanceTimersByTimeAsync(2000);
		// Most browsers are gone by now. A slow one must not lose the page at once.
		expect(screen.getByText(SENT).elements()).toHaveLength(0);
		await vi.advanceTimersByTimeAsync(8000);
		vi.useRealTimers();
		await expect.element(screen.getByText(SENT, { exact: true })).toBeVisible();
		await expect
			.element(screen.getByText('Go back to the app you came from.', { exact: true }))
			.toBeVisible();
		expect(screen.getByRole('button').elements()).toHaveLength(0);
		await vi.waitFor(() => expect(document.activeElement?.textContent).toContain(SENT));
		expect(call).toHaveBeenCalledOnce();
		expect(loadPage).toHaveBeenCalledOnce();
	});

	it('leaves no timer behind when the page goes away', async () => {
		approve.mockResolvedValue(BACK);
		const screen = await ready();
		const { waiting, clear } = watchTimers();
		press(allow(screen));
		await vi.waitFor(() => expect(loadPage).toHaveBeenCalledOnce());
		await vi.waitFor(() => expect(waiting()).toHaveLength(1));
		await screen.unmount();
		expect(clear).toHaveBeenCalledWith(waiting()[0]);
	});
});

describe('Sign out while an answer is out', () => {
	it('is held until the answer is in', async () => {
		let fail!: (reason: unknown) => void;
		approve.mockReturnValue(new Promise((_, no) => (fail = no)));
		const screen = await ready();
		press(allow(screen));
		await expect.element(signOut(screen)).toHaveAttribute('aria-disabled', 'true');
		press(signOut(screen));
		expect(logout).not.toHaveBeenCalled();
		fail(new Error('made-up'));
		await expect.element(signOut(screen)).toHaveAttribute('aria-disabled', 'false');
		press(signOut(screen));
		expect(logout).toHaveBeenCalledOnce();
	});
});

describe('a sign out that may not have worked', () => {
	const failing = async () => {
		session.beginSignOut();
		session.markSignOutUnconfirmed();
		session.endSignOut();
		throw new Error('made-up');
	};
	async function failed() {
		logout.mockImplementation(failing);
		const screen = await ready();
		press(signOut(screen));
		await vi.waitFor(() =>
			expect(vi.mocked(goto).mock.calls).toEqual([
				['/link/consent', expect.objectContaining({ replaceState: true })]
			])
		);
		// The new address, as the page's load gives it.
		await screen.rerender({ request: null });
		return screen;
	}

	it('does not say that the player is signed out, and offers to try again', async () => {
		const screen = await failed();
		await expect.element(screen.getByText(UNSURE)).toBeVisible();
		await expect.element(screen.getByText(UNSURE_TEXT)).toBeVisible();
		expect(screen.getByText("You're signed out.", { exact: true }).elements()).toHaveLength(0);
		expect(screen.container.textContent).not.toContain('Paddle Planner');
		await vi.waitFor(() => expect(document.activeElement?.textContent).toContain(UNSURE));
		expect(session.isSignedIn).toBe(false);
		expect(screen.getByRole('button').elements()).toHaveLength(1);
	});

	it('says so again after another failure, then that the player is signed out', async () => {
		const screen = await failed();
		await again(screen).click();
		await vi.waitFor(() => expect(logout).toHaveBeenCalledTimes(2));
		await vi.waitFor(() => expect(document.activeElement?.textContent).toContain(UNSURE));
		logout.mockImplementation(async () => {
			session.beginSignOut();
			session.apply({ status: 'signed_out' });
			session.endSignOut();
		});
		await again(screen).click();
		await expect.element(screen.getByText("You're signed out.", { exact: true })).toBeVisible();
		expect(screen.getByText(UNSURE).elements()).toHaveLength(0);
		expect(screen.getByRole('button').elements()).toHaveLength(0);
		await vi.waitFor(() =>
			expect(document.activeElement?.textContent).toContain("You're signed out.")
		);
	});

	it('still says so when the player comes back to the page (frontend#652)', async () => {
		session.markSignOutUnconfirmed();
		const screen = await render(LinkConsent, { request: null });
		await expect.element(screen.getByText(UNSURE)).toBeVisible();
		expect(screen.getByText("You're signed out.", { exact: true }).elements()).toHaveLength(0);
	});
});
