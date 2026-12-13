/** The Connected apps page (frontend#277). Made-up players and apps only. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { userEvent } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import { AppError, type AppErrorFields } from '#lib/api/index.js';
import { session } from '#lib/features/auth/index.js';
import * as services from '../services.js';
import type { LinkedApp } from '../services.js';
import ConnectedApps from './connected-apps.svelte';

vi.mock('$app/navigation', () => ({ goto: vi.fn(async () => {}), invalidateAll: vi.fn() }));
// A removal asks who is signed in first. Here the answer is always the account of these tests:
// another one is in src/routes/profile/connected-apps-two-tabs.svelte.test.ts.
const { refreshSession } = vi.hoisted(() => ({ refreshSession: vi.fn() }));
vi.mock('#lib/features/auth/services.js', async (importOriginal) => ({
	...(await importOriginal<Record<string, unknown>>()),
	refreshSession
}));
// The services have their own tests against the mock API. Here they are stand-ins.
vi.mock('../services.js', () => ({ listLinkedApps: vi.fn(), removeLinkedApp: vi.fn() }));

const list = vi.mocked(services.listLinkedApps);
const remove = vi.mocked(services.removeLinkedApp);

const EMAIL = 'player@example.com';
const PLANNER: LinkedApp = {
	application: 'planner-id',
	name: 'Paddle Planner',
	owner: { kind: 'platform', organizer: null, name: null },
	scopes: [
		{ scope: 'a', description: 'Made-up description one.' },
		{ scope: 'b', description: 'Made-up description two.' }
	],
	linked_at: '2026-03-14T18:00:00Z',
	last_used_at: '2026-05-02T18:00:00Z'
};
const SIGN_UPS: LinkedApp = {
	application: 'sign-ups-id',
	name: 'Test Sign-ups',
	owner: { kind: 'organizer', organizer: 'G-TEST-0001', name: 'Test Paddle League' },
	scopes: [{ scope: 'a', description: 'Made-up description one.' }],
	linked_at: '2026-04-20T18:00:00Z',
	last_used_at: null
};

const INTRO =
	"These apps are linked to your OPEN account. You can remove an app's access at any time.";
const EMPTY = 'No apps are linked to your OPEN account.';
const EMPTY_HINT =
	'If you link your account to an app with Log in with OPEN, you can see it and remove it here.';
const LOAD_FAILED =
	"We can't load your connected apps right now. Check your connection and try again.";
const CONFIRM_TEXT =
	"It can't use its link to your OPEN account any more, and has to ask you before it can link again. It keeps what it has already seen. Like any partner app, it can still look up your ratings with your OPEN Code.";
const REMOVED = 'Paddle Planner is no longer linked to your OPEN account.';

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

function deferred<T>() {
	let resolve!: (value: T) => void;
	let reject!: (reason: unknown) => void;
	const promise = new Promise<T>((yes, no) => ([resolve, reject] = [yes, no]));
	return { promise, resolve, reject };
}

type Screen = Awaited<ReturnType<typeof render>>;
const removeButton = (screen: Screen, name = 'Paddle Planner') =>
	screen.getByRole('button', { name: `Remove access for ${name}`, exact: true });
const dialog = (screen: Screen) => screen.getByRole('alertdialog');
const confirm = (screen: Screen) =>
	dialog(screen).getByRole('button', { name: 'Remove access', exact: true });
const cancel = (screen: Screen) => dialog(screen).getByRole('button', { name: 'Cancel' });
const tryAgain = (screen: Screen) => screen.getByRole('button', { name: 'Try again' });
const none = (locator: ReturnType<typeof dialog>) =>
	expect.element(locator).not.toBeInTheDocument();
const settle = () => new Promise((resolve) => setTimeout(resolve, 50));
const textOf = (element: Element) => element.textContent?.replace(/\s+/g, ' ').trim();

/** A date as the page writes it, in this machine's language and time zone. */
const date = (iso: string) =>
	new Intl.DateTimeFormat(undefined, { dateStyle: 'long' })
		.format(new Date(iso))
		.replace(/\s+/g, ' ');

const open = () => render(ConnectedApps);
async function ready() {
	const screen = await open();
	await expect.element(removeButton(screen)).toBeVisible();
	return screen;
}
async function asked() {
	const screen = await ready();
	await removeButton(screen).click();
	await expect.element(dialog(screen)).toBeVisible();
	return screen;
}

beforeEach(() => {
	vi.resetAllMocks();
	list.mockResolvedValue([PLANNER, SIGN_UPS]);
	remove.mockResolvedValue();
	refreshSession.mockResolvedValue({ status: 'signed_in', email: EMAIL });
	session.apply({ status: 'signed_in', email: EMAIL });
});
afterEach(() => session.reset());

describe('the list', () => {
	it('shows each app in the order the backend sends them', async () => {
		const screen = await ready();
		await expect.element(screen.getByText(INTRO)).toBeVisible();
		const rows = screen.getByTestId('linked-app').elements();
		// innerText puts a break between blocks, as the page shows them.
		expect(rows.map((row) => (row as HTMLElement).innerText.replace(/\s+/g, ' ').trim())).toEqual([
			`Paddle Planner It's a partner platform. OPEN doesn't run it. It can: Made-up description one. Made-up description two. Linked ${date(PLANNER.linked_at)} Last used ${date(PLANNER.last_used_at!)} Remove access for Paddle Planner`,
			`Test Sign-ups It is run by Test Paddle League (G-TEST-0001). It can: Made-up description one. Linked ${date(SIGN_UPS.linked_at)} Not used yet Remove access for Test Sign-ups`
		]);
		await none(screen.getByText(EMPTY));
	});

	it('says nothing about what an app can do when it holds no scope', async () => {
		list.mockResolvedValue([{ ...PLANNER, scopes: [] }]);
		const screen = await ready();
		expect(screen.container.textContent).not.toContain('It can:');
	});

	it('says so when there is no app, with no list and no button', async () => {
		list.mockResolvedValue([]);
		const screen = await open();
		await expect.element(screen.getByText(EMPTY)).toBeVisible();
		await expect.element(screen.getByText(EMPTY_HINT)).toBeVisible();
		expect(screen.getByRole('list').elements()).toHaveLength(0);
		expect(screen.getByRole('button').elements()).toHaveLength(0);
		await none(screen.getByText(INTRO));
	});

	it('shows that it is loading, and nothing else', async () => {
		list.mockReturnValue(new Promise(() => {}));
		const screen = await open();
		await expect
			.element(screen.getByRole('status'))
			.toMatchTextContent('Loading your connected apps…');
		expect(screen.getByRole('button').elements()).toHaveLength(0);
		await none(screen.getByText(EMPTY));
	});

	it('keeps focus in the content when a failed load is tried again', async () => {
		const second = deferred<LinkedApp[]>();
		list.mockRejectedValueOnce(offline()).mockReturnValueOnce(second.promise);
		const screen = await open();
		await expect.element(screen.getByRole('alert')).toMatchTextContent(LOAD_FAILED);
		await none(screen.getByText(EMPTY));
		(tryAgain(screen).element() as HTMLElement).focus();
		await userEvent.keyboard('{Enter}');
		await expect.element(screen.getByRole('status')).toBeInTheDocument();
		const inContent = () =>
			document.activeElement !== document.body && screen.container.contains(document.activeElement);
		await vi.waitFor(() => expect(inContent()).toBe(true));
		second.resolve([PLANNER]);
		await expect.element(removeButton(screen)).toBeVisible();
		expect(inContent()).toBe(true);
		await userEvent.keyboard('{Tab}');
		await expect.element(removeButton(screen)).toHaveFocus();
	});
});

describe('the confirm', () => {
	it('names the app and says what removing does and does not do', async () => {
		const screen = await asked();
		await expect.element(dialog(screen)).toHaveAccessibleName('Remove access for Paddle Planner?');
		await expect.element(dialog(screen)).toHaveAccessibleDescription(CONFIRM_TEXT);
		await expect.element(cancel(screen)).toHaveFocus();
		expect(remove).not.toHaveBeenCalled();
	});

	it.each([
		['Cancel', (screen: Screen) => cancel(screen).click()],
		['Escape', () => userEvent.keyboard('{Escape}')]
	])('%s changes nothing and gives the button its focus back', async (_, close) => {
		const screen = await asked();
		await close(screen);
		await none(dialog(screen));
		await expect.element(removeButton(screen)).toHaveFocus();
		expect(remove).not.toHaveBeenCalled();
		expect(screen.getByTestId('linked-app').elements()).toHaveLength(2);
	});
});

describe('a removal', () => {
	it.each([
		['a 204', () => Promise.resolve()],
		['a 404, when it was gone already', () => Promise.reject(gone())]
	])('after %s takes the app away and puts focus on the message', async (_, answer) => {
		remove.mockImplementation(answer);
		const screen = await asked();
		await confirm(screen).click();
		await none(dialog(screen));
		await expect.element(screen.getByText(REMOVED)).toBeVisible();
		await vi.waitFor(() => expect(textOf(document.activeElement!)).toBe(REMOVED));
		expect(remove.mock.calls.map(([id]) => id)).toEqual(['planner-id']);
		expect(screen.getByTestId('linked-app').elements()).toHaveLength(1);
		await none(removeButton(screen));
		await expect.element(removeButton(screen, 'Test Sign-ups')).toBeVisible();
	});

	it('of the last app shows the empty text under the message', async () => {
		list.mockResolvedValue([PLANNER]);
		const screen = await asked();
		await confirm(screen).click();
		await expect.element(screen.getByText(REMOVED)).toBeVisible();
		await expect.element(screen.getByText(EMPTY)).toBeVisible();
		expect(screen.getByRole('button').elements()).toHaveLength(0);
	});

	it('of one app after another names each', async () => {
		const screen = await asked();
		await confirm(screen).click();
		await expect.element(screen.getByText(REMOVED)).toBeVisible();
		await removeButton(screen, 'Test Sign-ups').click();
		await confirm(screen).click();
		const second = 'Test Sign-ups is no longer linked to your OPEN account.';
		await expect.element(screen.getByText(second)).toBeVisible();
		await none(screen.getByText(REMOVED));
		await vi.waitFor(() => expect(textOf(document.activeElement!)).toBe(second));
		expect(remove.mock.calls.map(([id]) => id)).toEqual(['planner-id', 'sign-ups-id']);
	});

	it('is sent once, and the dialog stays until the answer', async () => {
		const answer = deferred<void>();
		remove.mockReturnValue(answer.promise);
		const screen = await asked();
		const pressed = confirm(screen).element() as HTMLElement;
		pressed.click();
		pressed.click();
		await expect.element(confirm(screen)).toHaveAttribute('aria-busy', 'true');
		await expect.element(confirm(screen)).toHaveAttribute('aria-disabled', 'true');
		await expect.element(cancel(screen)).toHaveAttribute('aria-disabled', 'true');
		(cancel(screen).element() as HTMLElement).click();
		await userEvent.keyboard('{Escape}');
		await settle();
		await expect.element(dialog(screen)).toBeVisible();
		expect(remove).toHaveBeenCalledOnce();
		answer.resolve();
		await none(dialog(screen));
		await expect.element(screen.getByText(REMOVED)).toBeVisible();
	});

	it.each([
		['a lost connection', offline(), "Can't reach it."],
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
	])('that meets %s stays open, keeps the app and can be tried again', async (_, failure, text) => {
		remove.mockRejectedValueOnce(failure).mockResolvedValueOnce();
		const screen = await asked();
		await confirm(screen).click();
		await expect.element(dialog(screen).getByRole('alert')).toMatchTextContent(text);
		await expect.element(confirm(screen)).toHaveAttribute('aria-disabled', 'false');
		expect(screen.getByTestId('linked-app').elements()).toHaveLength(2);
		await none(screen.getByText(REMOVED));
		await confirm(screen).click();
		await none(dialog(screen));
		await expect.element(screen.getByText(REMOVED)).toBeVisible();
	});

	it('that lost its answer counts as done when the retry says the app is gone', async () => {
		remove.mockRejectedValueOnce(offline()).mockRejectedValueOnce(gone());
		const screen = await asked();
		await confirm(screen).click();
		await expect.element(dialog(screen).getByRole('alert')).toBeVisible();
		await confirm(screen).click();
		await expect.element(screen.getByText(REMOVED)).toBeVisible();
		await none(removeButton(screen));
	});

	it('does not show an earlier failure when the confirm opens again', async () => {
		remove.mockRejectedValueOnce(offline());
		const screen = await asked();
		await confirm(screen).click();
		await expect.element(dialog(screen).getByRole('alert')).toBeVisible();
		await cancel(screen).click();
		await none(dialog(screen));
		await expect.element(removeButton(screen)).toHaveFocus();
		await removeButton(screen, 'Test Sign-ups').click();
		await expect.element(dialog(screen)).toHaveAccessibleName('Remove access for Test Sign-ups?');
		expect(dialog(screen).getByRole('alert').elements()).toHaveLength(0);
	});
});

describe('a late answer', () => {
	const otherAccount = () => session.apply({ status: 'signed_in', email: 'other@example.com' });

	it('to the list shows nothing for another account', async () => {
		const answer = deferred<LinkedApp[]>();
		list.mockReturnValue(answer.promise);
		const screen = await open();
		otherAccount();
		answer.resolve([PLANNER]);
		await settle();
		expect(screen.container.textContent).not.toContain('Paddle Planner');
	});

	it.each([
		['an answer', (answer: ReturnType<typeof deferred<void>>) => answer.resolve()],
		['a failure', (answer: ReturnType<typeof deferred<void>>) => answer.reject(offline())]
	])('to a removal does nothing for another account (%s)', async (_, end) => {
		const answer = deferred<void>();
		remove.mockReturnValue(answer.promise);
		const screen = await asked();
		await confirm(screen).click();
		otherAccount();
		end(answer);
		await settle();
		await none(screen.getByText(REMOVED));
		expect(screen.getByRole('alert').elements()).toHaveLength(0);
	});

	it('after the page is gone does nothing', async () => {
		const answer = deferred<void>();
		remove.mockReturnValue(answer.promise);
		const screen = await asked();
		await confirm(screen).click();
		await screen.unmount();
		const outside = document.createElement('button');
		document.body.append(outside);
		outside.focus();
		answer.resolve();
		await settle();
		expect(document.activeElement).toBe(outside);
		expect(document.body.textContent).not.toContain(REMOVED);
		outside.remove();
	});
});

it('stores nothing on the device', async () => {
	const before = [localStorage.length, sessionStorage.length, document.cookie];
	const screen = await asked();
	await confirm(screen).click();
	await expect.element(screen.getByText(REMOVED)).toBeVisible();
	expect([localStorage.length, sessionStorage.length, document.cookie]).toEqual(before);
});
