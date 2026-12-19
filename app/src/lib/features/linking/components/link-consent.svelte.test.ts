/** The consent page of Log in with OPEN (frontend#520). Made-up players and platforms only. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { userEvent } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import { goto } from '$app/navigation';
import { AppError, type AppErrorFields } from '#lib/api/index.js';
import { buildCode, type PlayerCode } from '#lib/domain/index.js';
import { loadPage, session, setSignOutWarning } from '#lib/features/auth/index.js';
import { myCode } from '#lib/features/players/index.js';
import * as services from '../services.js';
import type { LinkRequest } from '../services.js';
import LinkConsent from './link-consent.svelte';

vi.mock('$app/navigation', () => ({ goto: vi.fn(async () => {}), invalidateAll: vi.fn() }));
// The one place that loads a page from elsewhere. Here it would end the test page.
vi.mock('#lib/features/auth/page-load.js', () => ({ loadPage: vi.fn() }));
// The sign out call, which only the auth feature's own button makes.
const { logout } = vi.hoisted(() => ({ logout: vi.fn<() => Promise<void>>() }));
vi.mock('#lib/features/auth/services.js', async (importOriginal) => ({
	...(await importOriginal<Record<string, unknown>>()),
	logout
}));
// The services have their own tests against the mock API. Here they are stand-ins.
vi.mock('../services.js', () => ({
	getLinkRequest: vi.fn(),
	approveLinkRequest: vi.fn(),
	denyLinkRequest: vi.fn()
}));

const read = vi.mocked(services.getLinkRequest);
const approve = vi.mocked(services.approveLinkRequest);
const deny = vi.mocked(services.denyLinkRequest);

const HANDLE = 'a'.repeat(43);
const OTHER_HANDLE = 'b'.repeat(43);
const EMAIL = 'player@example.com';
const CODE = buildCode('player', '9HJD3XK') as PlayerCode;
const BACK = 'https://planner.example/back?code=made-up&state=x';
const ENDED = 'This request has ended.';
const MAYBE = 'This request may already have been answered.';
const START_AGAIN = 'Go back to the app you came from and start again.';

const REQUEST: LinkRequest = {
	application: 'Paddle Planner',
	owner: { kind: 'platform', organizer: null, name: null },
	scopes: [
		{ scope: 'a', description: 'Made-up description one.' },
		{ scope: 'b', description: 'Made-up description two.' }
	],
	expires_at: '2026-12-12T12:10:00Z'
};

const error = (fields: Partial<AppErrorFields>) =>
	new AppError({
		kind: 'server',
		status: 500,
		code: 'x',
		message: 'Something went wrong on our side. Wait a moment, then try again.',
		fields: {},
		...fields
	});
const gone = () => error({ kind: 'not_found', status: 404, code: 'not_found', message: 'x' });
const offline = () =>
	error({ kind: 'network', status: null, code: 'network_error', message: "Can't reach it." });
const notAllowed = (message: string) =>
	error({ kind: 'forbidden', status: 403, code: 'link_not_allowed', message });

function deferred<T>() {
	let resolve!: (value: T) => void;
	let reject!: (reason: unknown) => void;
	const promise = new Promise<T>((yes, no) => ([resolve, reject] = [yes, no]));
	return { promise, resolve, reject };
}

type Screen = Awaited<ReturnType<typeof render>>;
const allow = (screen: Screen) => screen.getByRole('button', { name: 'Allow', exact: true });
const refuse = (screen: Screen) => screen.getByRole('button', { name: "Don't allow" });
const signOut = (screen: Screen) => screen.getByRole('button', { name: 'Sign out' });
const none = (locator: ReturnType<typeof allow>) => expect.element(locator).not.toBeInTheDocument();
const settle = () => new Promise((resolve) => setTimeout(resolve, 50));

async function open(request: string | null = HANDLE) {
	const screen = await render(LinkConsent, { request });
	return screen;
}
async function ready() {
	const screen = await open();
	await expect.element(allow(screen)).toBeVisible();
	return screen;
}

beforeEach(() => {
	vi.resetAllMocks();
	read.mockResolvedValue(REQUEST);
	logout.mockImplementation(async () => session.apply({ status: 'signed_out' }));
	vi.spyOn(myCode, 'load').mockResolvedValue();
	session.apply({ status: 'signed_in', email: EMAIL });
	myCode.status = 'ready';
	myCode.code = CODE;
	myCode.displayName = 'Tamsin Vale';
});

afterEach(() => {
	vi.restoreAllMocks();
	myCode.reset();
	session.reset();
});

describe('what the page shows', () => {
	it('names the application, the platform, each description and the signed-in player', async () => {
		const screen = await ready();
		await expect
			.element(screen.getByRole('heading', { level: 1, name: 'Link your account', exact: true }))
			.toBeVisible();
		await expect
			.element(screen.getByText('Paddle Planner wants to link to your OPEN account.'))
			.toBeVisible();
		await expect
			.element(screen.getByText("It's a partner platform. OPEN doesn't run it."))
			.toBeVisible();
		const items = screen.getByRole('listitem').elements();
		expect(items.map((item) => item.textContent?.trim())).toEqual([
			'Made-up description one.',
			'Made-up description two.'
		]);
		await expect.element(screen.getByText('Tamsin Vale')).toBeVisible();
		await expect.element(screen.getByText(CODE)).toBeVisible();
		expect(read.mock.calls.map(([handle]) => handle)).toEqual([HANDLE]);
	});

	it('names the organizer that runs it, with its OPEN Code', async () => {
		read.mockResolvedValue({
			...REQUEST,
			owner: { kind: 'organizer', organizer: 'G-TEST-0001', name: 'Test Paddle League' }
		});
		const screen = await ready();
		await expect
			.element(screen.getByText('It is run by Test Paddle League (G-TEST-0001).'))
			.toBeVisible();
	});

	it('shows the email of an account with no player', async () => {
		myCode.reset();
		myCode.status = 'needs-details';
		const screen = await ready();
		await expect.element(screen.getByText(EMAIL)).toBeVisible();
	});

	it('sends nothing by itself, and gives no button the focus', async () => {
		await ready();
		await settle();
		expect(approve).not.toHaveBeenCalled();
		expect(deny).not.toHaveBeenCalled();
		expect(document.activeElement?.tagName).not.toBe('BUTTON');
	});

	it('says nothing about age or about removing an app', async () => {
		const screen = await ready();
		expect(screen.container.textContent).not.toMatch(/\bage\b|18|remove|disconnect/i);
	});
});

describe('an answer', () => {
	it.each([
		['Allow', allow, approve, deny],
		["Don't allow", refuse, deny, approve]
	])('%s is sent once, then opens the address', async (_, button, sent, other) => {
		const answer = deferred<string>();
		sent.mockReturnValue(answer.promise);
		const screen = await ready();
		const pressed = button(screen).element() as HTMLElement;
		pressed.click();
		pressed.click();
		(allow(screen).element() as HTMLElement).click();
		(refuse(screen).element() as HTMLElement).click();
		await expect.element(button(screen)).toHaveAttribute('aria-busy', 'true');
		await expect.element(allow(screen)).toHaveAttribute('aria-disabled', 'true');
		await expect.element(refuse(screen)).toHaveAttribute('aria-disabled', 'true');
		expect(sent.mock.calls.map(([handle]) => handle)).toEqual([HANDLE]);
		expect(loadPage).not.toHaveBeenCalled();
		answer.resolve(BACK);
		await vi.waitFor(() => expect(vi.mocked(loadPage).mock.calls).toEqual([[BACK]]));
		// Still busy while the browser leaves, so nothing can be sent a second time.
		pressed.click();
		expect(sent).toHaveBeenCalledOnce();
		expect(other).not.toHaveBeenCalled();
	});

	it.each(['http://planner.example/', 'javascript:alert(1)', 'planner://back', '/matches', ''])(
		'never opens %j, and says so with no button left',
		async (address) => {
			approve.mockResolvedValue(address);
			const screen = await ready();
			await allow(screen).click();
			await expect
				.element(screen.getByText("We can't open the address this app gave us."))
				.toBeVisible();
			expect(loadPage).not.toHaveBeenCalled();
			expect(screen.getByRole('button').elements()).toHaveLength(0);
		}
	);
});

describe('a request that is gone', () => {
	it('with no request in the address asks for nothing and says so', async () => {
		const screen = await open(null);
		await expect.element(screen.getByText(ENDED)).toBeVisible();
		await expect.element(screen.getByText(START_AGAIN)).toBeVisible();
		expect(read).not.toHaveBeenCalled();
		expect(screen.getByRole('button').elements()).toHaveLength(0);
	});

	it('is the same when the backend does not know it', async () => {
		read.mockRejectedValue(gone());
		const screen = await open();
		await expect.element(screen.getByText(ENDED)).toBeVisible();
		await expect.element(screen.getByText(START_AGAIN)).toBeVisible();
		expect(screen.getByRole('button').elements()).toHaveLength(0);
	});

	it('is the same when it ended while the page was open, and moves focus to the notice', async () => {
		approve.mockRejectedValue(gone());
		const screen = await ready();
		await allow(screen).click();
		await expect.element(screen.getByText(ENDED)).toBeVisible();
		expect(screen.getByRole('button').elements()).toHaveLength(0);
		await vi.waitFor(() => expect(document.activeElement?.textContent).toContain(ENDED));
	});
});

describe('an account that may not link', () => {
	it('shows the message, takes Allow away and can still turn it down', async () => {
		approve.mockRejectedValue(notAllowed('Made-up reason.'));
		deny.mockResolvedValue(BACK);
		const screen = await ready();
		await allow(screen).click();
		await expect.element(screen.getByText('Made-up reason.')).toBeVisible();
		await none(allow(screen));
		expect(screen.getByRole('link').elements()).toHaveLength(0);
		await vi.waitFor(() =>
			expect(document.activeElement?.textContent).toContain('Made-up reason.')
		);
		await refuse(screen).click();
		await vi.waitFor(() => expect(loadPage).toHaveBeenCalledWith(BACK));
	});

	it('links to Home, where the profile is created, for an account with no player', async () => {
		myCode.reset();
		myCode.status = 'needs-details';
		approve.mockRejectedValue(notAllowed('Create it first.'));
		const screen = await ready();
		await allow(screen).click();
		await expect
			.element(screen.getByRole('link', { name: 'Create your profile' }))
			.toHaveAttribute('href', '/');
		await expect.element(refuse(screen)).toBeVisible();
	});
});

describe('a call that fails', () => {
	it.each([
		['offline', offline(), "Can't reach it."],
		[
			'a server error',
			error({}),
			'Something went wrong on our side. Wait a moment, then try again.'
		],
		[
			'a limit',
			error({ kind: 'throttled', status: 429, code: 'throttled', message: 'x', retryAfter: 60 }),
			'Too many tries. Try again in a minute.'
		]
	])('%s keeps both buttons and says what to do', async (_, failure, text) => {
		for (const [button, call] of [
			[allow, approve],
			[refuse, deny]
		] as const) {
			call.mockRejectedValueOnce(failure).mockResolvedValueOnce(BACK);
			const screen = await ready();
			await button(screen).click();
			await expect.element(screen.getByRole('alert')).toMatchTextContent(text);
			await expect.element(allow(screen)).toHaveAttribute('aria-disabled', 'false');
			await expect.element(refuse(screen)).toHaveAttribute('aria-disabled', 'false');
			expect(loadPage).not.toHaveBeenCalled();
			await button(screen).click();
			await vi.waitFor(() => expect(loadPage).toHaveBeenCalledWith(BACK));
			vi.mocked(loadPage).mockClear();
			await screen.unmount();
		}
	});

	it('then a 404 on the retry says it may already have been answered', async () => {
		approve.mockRejectedValueOnce(offline()).mockRejectedValueOnce(gone());
		const screen = await ready();
		await allow(screen).click();
		await expect.element(screen.getByRole('alert')).toBeVisible();
		await allow(screen).click();
		await expect.element(screen.getByText(MAYBE)).toBeVisible();
		await none(screen.getByText(ENDED));
		expect(screen.getByRole('button').elements()).toHaveLength(0);
	});

	it('on the read offers to try again', async () => {
		read.mockRejectedValueOnce(offline());
		const screen = await open();
		await expect.element(screen.getByRole('alert')).toMatchTextContent("Can't reach it.");
		await none(allow(screen));
		await screen.getByRole('button', { name: 'Try again' }).click();
		await expect.element(allow(screen)).toBeVisible();
	});

	it('for updated agreements keeps both buttons, and never sends again by itself', async () => {
		approve.mockRejectedValueOnce(
			error({
				kind: 'forbidden',
				status: 403,
				code: 'agreements_required',
				message: 'Accept the updated terms at the top of the page, then try again.'
			})
		);
		const screen = await ready();
		await allow(screen).click();
		await expect.element(screen.getByRole('alert')).toMatchTextContent('Accept the updated terms');
		// What the layout does after the player accepts: the load runs again with the same address.
		await screen.rerender({ request: HANDLE });
		await settle();
		expect(approve).toHaveBeenCalledOnce();
		await expect.element(allow(screen)).toHaveAttribute('aria-disabled', 'false');
		await expect.element(refuse(screen)).toHaveAttribute('aria-disabled', 'false');
	});
});

describe('a late answer', () => {
	const otherAccount = () => session.apply({ status: 'signed_in', email: 'other@example.com' });
	const signedOut = () => session.apply({ status: 'signed_out' });

	it.each([
		['another account', otherAccount],
		['nobody', signedOut]
	])('to an approval opens nothing once %s is signed in', async (_, change) => {
		const answer = deferred<string>();
		approve.mockReturnValue(answer.promise);
		const screen = await ready();
		await allow(screen).click();
		read.mockReturnValue(new Promise(() => {}));
		change();
		await none(screen.getByText('Paddle Planner wants to link to your OPEN account.'));
		answer.resolve(BACK);
		await settle();
		expect(loadPage).not.toHaveBeenCalled();
	});

	it('to a read never shows for another account', async () => {
		const first = deferred<LinkRequest>();
		read.mockReturnValueOnce(first.promise).mockRejectedValueOnce(gone());
		const screen = await open();
		otherAccount();
		await expect.element(screen.getByText(ENDED)).toBeVisible();
		first.resolve(REQUEST);
		await settle();
		expect(screen.container.textContent).not.toContain('Paddle Planner');
	});

	it('for another request neither shows nor opens anything', async () => {
		const answer = deferred<string>();
		approve.mockReturnValue(answer.promise);
		const screen = await ready();
		await allow(screen).click();
		read.mockResolvedValue({ ...REQUEST, application: 'Second Planner' });
		await screen.rerender({ request: OTHER_HANDLE });
		await expect
			.element(screen.getByText('Second Planner wants to link to your OPEN account.'))
			.toBeVisible();
		answer.resolve(BACK);
		await settle();
		expect(loadPage).not.toHaveBeenCalled();
		await expect.element(allow(screen)).toHaveAttribute('aria-disabled', 'false');
	});

	it('after the page is gone opens nothing', async () => {
		const answer = deferred<string>();
		approve.mockReturnValue(answer.promise);
		const screen = await ready();
		await allow(screen).click();
		await screen.unmount();
		answer.resolve(BACK);
		await settle();
		expect(loadPage).not.toHaveBeenCalled();
	});
});

describe('Not you? Sign out', () => {
	it('signs out without an answer, and drops the request from the address and the history', async () => {
		const screen = await ready();
		await expect.element(screen.getByText('Not you?')).toBeVisible();
		await signOut(screen).click();
		await vi.waitFor(() =>
			expect(vi.mocked(goto).mock.calls).toEqual([
				['/link/consent', expect.objectContaining({ replaceState: true })]
			])
		);
		expect(approve).not.toHaveBeenCalled();
		expect(deny).not.toHaveBeenCalled();
		expect(loadPage).not.toHaveBeenCalled();
		expect(screen.container.textContent).not.toContain('Paddle Planner');
	});

	it('lets nothing be sent while it signs out', async () => {
		let finish!: () => void;
		logout.mockImplementation(() => {
			session.beginSignOut();
			return new Promise((resolve) => (finish = resolve));
		});
		const screen = await ready();
		await signOut(screen).click();
		await expect.element(allow(screen)).toHaveAttribute('aria-disabled', 'true');
		await expect.element(refuse(screen)).toHaveAttribute('aria-disabled', 'true');
		(allow(screen).element() as HTMLElement).click();
		(refuse(screen).element() as HTMLElement).click();
		expect(approve).not.toHaveBeenCalled();
		expect(deny).not.toHaveBeenCalled();
		finish();
	});

	it('still warns first about matches that only this device has', async () => {
		const stop = setSignOutWarning(() => 'Made-up warning.');
		const screen = await ready();
		await signOut(screen).click();
		const dialog = screen.getByRole('alertdialog');
		await expect.element(dialog.getByText('Made-up warning.')).toBeVisible();
		await dialog.getByRole('button', { name: 'Stay signed in' }).click();
		await none(dialog);
		expect(logout).not.toHaveBeenCalled();
		await expect.element(allow(screen)).toHaveAttribute('aria-disabled', 'false');
		stop();
	});

	it('says what to do once signed out, with no button', async () => {
		session.apply({ status: 'signed_out' });
		const screen = await open(null);
		await expect.element(screen.getByText("You're signed out.")).toBeVisible();
		await expect.element(screen.getByText(START_AGAIN)).toBeVisible();
		await none(screen.getByText(ENDED));
		expect(read).not.toHaveBeenCalled();
		expect(screen.getByRole('button').elements()).toHaveLength(0);
	});

	it('works with the keyboard alone, in the order of the page', async () => {
		approve.mockReturnValue(new Promise(() => {}));
		const screen = await ready();
		(signOut(screen).element() as HTMLElement).focus();
		await userEvent.keyboard('{Tab}');
		expect(document.activeElement).toBe(allow(screen).element());
		await userEvent.keyboard('{Tab}');
		expect(document.activeElement).toBe(refuse(screen).element());
		await userEvent.keyboard('{Shift>}{Tab}{/Shift}{Enter}');
		expect(approve).toHaveBeenCalledOnce();
	});
});
