/**
 * Connected apps when another tab signs out or changes the account (frontend#277). The tabs share
 * one cookie, so a removal sent without looking would be the other account's. Through the route
 * page, which keys the list on the account. Made-up players and apps only.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { userEvent } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import { session } from '#lib/features/auth/index.js';
import Page from './connected-apps/+page.svelte';

type State = Parameters<typeof session.apply>[0];
const { list, remove, readSession, invalidateAll } = vi.hoisted(() => ({
	list: vi.fn<() => Promise<unknown[]>>(),
	remove: vi.fn<(application: string) => Promise<void>>(),
	/** What the backend says when it is asked who is signed in. */
	readSession: vi.fn<() => Promise<State>>(),
	invalidateAll: vi.fn<() => Promise<void>>()
}));
vi.mock('$app/navigation', () => ({ goto: vi.fn(async () => {}), invalidateAll }));
vi.mock('#lib/features/auth/services.js', async (importOriginal) => ({
	...(await importOriginal<Record<string, unknown>>()),
	// As the real one: the answer goes into the session store.
	refreshSession: async () => {
		const state = await readSession();
		session.apply(state);
		return state;
	}
}));
vi.mock('#lib/features/linking/services.js', async (importOriginal) => ({
	...(await importOriginal<Record<string, unknown>>()),
	listLinkedApps: list,
	removeLinkedApp: remove
}));

const MINE: State = { status: 'signed_in', email: 'player@example.com' };
const THEIRS: State = { status: 'signed_in', email: 'other@example.com' };
// Both accounts linked the same app, so a removal for the wrong one would work.
const PLANNER = {
	application: 'planner-id',
	name: 'Paddle Planner',
	owner: { kind: 'platform', organizer: null, name: null },
	scopes: [],
	linked_at: '2026-03-14T18:00:00Z',
	last_used_at: null
};
const REMOVED = 'Paddle Planner is no longer linked to your OPEN account.';

function appError(fields: { kind: string; status: number | null; message: string }) {
	return Object.assign(new Error(fields.message), { code: 'x', fields: {}, ...fields });
}

type Screen = Awaited<ReturnType<typeof render>>;
const removeButton = (screen: Screen) =>
	screen.getByRole('button', { name: 'Remove access for Paddle Planner', exact: true });
const dialog = (screen: Screen) => screen.getByRole('alertdialog');
const confirm = (screen: Screen) =>
	dialog(screen).getByRole('button', { name: 'Remove access', exact: true });
const settle = () => new Promise((resolve) => setTimeout(resolve, 100));

async function asked() {
	const screen = await render(Page);
	await removeButton(screen).click();
	await expect.element(dialog(screen)).toBeVisible();
	return screen;
}

/** No dialog, no overlay, and the page scrolls and takes clicks again. */
async function nothingLeftBehind() {
	await vi.waitFor(() => {
		expect(document.querySelector('[role="alertdialog"]')).toBeNull();
		expect(document.querySelector('[data-slot="alert-dialog-overlay"]')).toBeNull();
		expect(getComputedStyle(document.body).overflow).not.toBe('hidden');
		expect(getComputedStyle(document.body).pointerEvents).not.toBe('none');
	});
}

beforeEach(() => {
	vi.resetAllMocks();
	list.mockResolvedValue([PLANNER]);
	remove.mockResolvedValue();
	invalidateAll.mockResolvedValue();
	readSession.mockResolvedValue(MINE);
	session.apply(MINE);
});
afterEach(() => session.reset());

describe('a removal asks who is signed in first', () => {
	it('and is sent when it is still the same account', async () => {
		const screen = await asked();
		await confirm(screen).click();
		await expect.element(screen.getByText(REMOVED)).toBeVisible();
		expect(readSession).toHaveBeenCalledOnce();
		expect(readSession.mock.invocationCallOrder[0]).toBeLessThan(
			remove.mock.invocationCallOrder[0]
		);
		expect(remove.mock.calls).toEqual([['planner-id']]);
	});

	it('and is not sent for another account, whose own list shows instead', async () => {
		readSession.mockResolvedValue(THEIRS);
		const screen = await asked();
		await confirm(screen).click();
		await vi.waitFor(() => expect(list).toHaveBeenCalledTimes(2));
		await nothingLeftBehind();
		await settle();
		expect(remove).not.toHaveBeenCalled();
		await expect.element(removeButton(screen)).toBeVisible();
		expect(document.body.textContent).not.toContain('no longer linked');
		expect(invalidateAll).not.toHaveBeenCalled();
	});

	it('and is not sent once signed out: the guard runs again and sign-in can say why', async () => {
		readSession.mockResolvedValue({ status: 'signed_out' });
		const screen = await asked();
		await confirm(screen).click();
		await vi.waitFor(() => expect(invalidateAll).toHaveBeenCalledOnce());
		expect(session.status).toBe('signed_out');
		expect(session.expired).toBe(true);
		await nothingLeftBehind();
		expect(remove).not.toHaveBeenCalled();
		expect(document.body.textContent).not.toContain('no longer linked');
	});

	it.each<State>([{ status: 'pending_mfa', types: ['totp'] }, { status: 'pending_verification' }])(
		'and is not sent while a sign-in is not finished ($status)',
		async (state) => {
			readSession.mockResolvedValue(state);
			const screen = await asked();
			await confirm(screen).click();
			await vi.waitFor(() => expect(invalidateAll).toHaveBeenCalledOnce());
			expect(session.status).toBe(state.status);
			expect(session.expired).toBe(false);
			await nothingLeftBehind();
			expect(remove).not.toHaveBeenCalled();
		}
	);

	it.each([
		['a lost connection', { kind: 'network', status: null, message: "Can't reach it." }],
		['a not found', { kind: 'not_found', status: 404, message: 'Made-up not found.' }]
	])('and says so when that meets %s, then can be tried again', async (_, fields) => {
		readSession.mockRejectedValueOnce(appError(fields));
		const screen = await asked();
		await confirm(screen).click();
		await expect.element(dialog(screen).getByRole('alert')).toBeVisible();
		expect(remove).not.toHaveBeenCalled();
		expect(document.body.textContent).not.toContain('no longer linked');
		await expect.element(confirm(screen)).toHaveAttribute('aria-disabled', 'false');
		await confirm(screen).click();
		await expect.element(screen.getByText(REMOVED)).toBeVisible();
		expect(remove).toHaveBeenCalledOnce();
	});

	it('and is busy from the press, so it asks and sends once', async () => {
		let answer!: (state: State) => void;
		readSession.mockReturnValue(new Promise((resolve) => (answer = resolve)));
		const screen = await asked();
		const pressed = confirm(screen).element() as HTMLElement;
		pressed.click();
		pressed.click();
		await expect.element(confirm(screen)).toHaveAttribute('aria-busy', 'true');
		await userEvent.keyboard('{Escape}');
		await settle();
		await expect.element(dialog(screen)).toBeVisible();
		expect(remove).not.toHaveBeenCalled();
		answer(MINE);
		await expect.element(screen.getByText(REMOVED)).toBeVisible();
		expect(readSession).toHaveBeenCalledOnce();
		expect(remove).toHaveBeenCalledOnce();
	});
});
