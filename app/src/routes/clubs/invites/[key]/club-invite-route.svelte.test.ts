/**
 * The club invite route (frontend#518), as the organizer's: one invite of one account at a time, its
 * key passed on nowhere, and the way to Sign in or the sign-out page keeps it. Made-up values only.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { goto } from '$app/navigation';
import { session, type ClubProfile } from '#lib/features/auth/index.js';
import { myCode } from '#lib/features/players/index.js';
import Page from './+page.svelte';

vi.mock('$app/navigation', () => ({
	goto: vi.fn(async () => {}),
	invalidateAll: vi.fn(async () => {}),
	afterNavigate: vi.fn()
}));
const { accept, logout, refreshSession } = vi.hoisted(() => ({
	accept: vi.fn<(key: string) => Promise<ClubProfile>>(),
	logout: vi.fn<() => Promise<void>>(),
	refreshSession: vi.fn()
}));
vi.mock('#lib/features/clubs/services.js', async (importOriginal) => ({
	...(await importOriginal<Record<string, unknown>>()),
	acceptClubInvite: accept,
	readClubs: async () => []
}));
vi.mock('#lib/features/auth/services.js', async (importOriginal) => ({
	...(await importOriginal<Record<string, unknown>>()),
	refreshSession,
	logout
}));

const JOINED = { club: 'C-TEST-0001', name: 'Osier Lane Club', city: '', region: '' };
const open = (key = 'first-key') => render(Page, { params: { key } } as never);
type Screen = Awaited<ReturnType<typeof open>>;
const button = (screen: Screen) => screen.getByRole('button', { name: 'Accept invite' });
const pause = () => new Promise((resolve) => setTimeout(resolve, 100));
const to = (page: string) => [
	`/account/${page}?next=${encodeURIComponent('/clubs/invites/first-key')}`,
	expect.objectContaining({ replaceState: true })
];

beforeEach(() => {
	vi.resetAllMocks();
	refreshSession.mockImplementation(async () => ({ status: session.status, email: session.email }));
	accept.mockResolvedValue(JOINED);
	session.apply({ status: 'signed_in', email: 'first@example.com' });
	session.clubs = [];
	session.mfaEnrolled = true;
	myCode.status = 'ready';
});
afterEach(() => {
	myCode.reset();
	session.reset();
});

it('keeps the address out of the Referer', async () => {
	await open();
	expect(document.querySelector('meta[name="referrer"]')?.getAttribute('content')).toBe(
		'no-referrer'
	);
});

it('starts again for another invite', async () => {
	const screen = await open();
	await button(screen).click();
	await expect.element(screen.getByText(/You are now an admin/)).toBeVisible();
	await screen.rerender({ params: { key: 'second-key' } } as never);
	await expect.element(button(screen)).toBeVisible();
	expect(accept).toHaveBeenCalledOnce();
});

it('starts again for another account, and drops the answer of the first', async () => {
	let answer!: (club: ClubProfile) => void;
	accept.mockReturnValue(new Promise((resolve) => (answer = resolve)));
	const screen = await open();
	await button(screen).click();
	await vi.waitFor(() => expect(accept).toHaveBeenCalledOnce());
	session.apply({ status: 'signed_in', email: 'second@example.com' });
	await expect.element(screen.getByText('second@example.com')).toBeVisible();
	answer(JOINED);
	await pause();
	expect(screen.container.textContent).not.toContain('You are now');
	expect(accept).toHaveBeenCalledOnce();
});

it('sends nothing when another tab signed in someone else', async () => {
	const screen = await open();
	refreshSession.mockResolvedValue({ status: 'signed_in', email: 'second@example.com' });
	await button(screen).click();
	await vi.waitFor(() => expect(refreshSession).toHaveBeenCalled());
	await pause();
	expect(accept).not.toHaveBeenCalled();
});

describe('with nobody signed in, goes in place of this page', () => {
	it('to Sign in with the invite, once', async () => {
		session.expire(session.mark());
		const screen = await open();
		await pause();
		expect(vi.mocked(goto).mock.calls).toEqual([to('login')]);
		expect(button(screen).elements()).toHaveLength(0);
	});

	it('to Sign in after "Not you? Sign out"', async () => {
		logout.mockImplementation(async () => session.apply({ status: 'signed_out' }));
		const screen = await open();
		await screen.getByRole('button', { name: 'Sign out', exact: true }).click();
		await pause();
		expect(vi.mocked(goto).mock.calls).toEqual([to('login')]);
		expect(accept).not.toHaveBeenCalled();
	});

	it('to the sign-out page after a sign out that was not confirmed', async () => {
		logout.mockImplementation(async () => {
			session.markSignOutUnconfirmed();
			throw new Error('no answer');
		});
		const screen = await open();
		await screen.getByRole('button', { name: 'Sign out', exact: true }).click();
		await pause();
		expect(vi.mocked(goto).mock.calls).toEqual([to('sign-out')]);
	});
});
