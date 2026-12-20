/** The sign-out page (frontend#652): one notice, and Sign in only after a confirmed try. */
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { afterNavigate, goto } from '$app/navigation';
import { page as appPage } from '$app/state';
import { session } from '#lib/features/auth/index.js';
import SignOutPage from './+page.svelte';

const { logout } = vi.hoisted(() => ({ logout: vi.fn<() => Promise<void>>() }));
vi.mock('#lib/features/auth/services.js', async (importOriginal) => ({
	...(await importOriginal<Record<string, unknown>>()),
	logout
}));
vi.mock('$app/navigation', () => ({ goto: vi.fn(async () => {}), afterNavigate: vi.fn() }));
vi.mock('$app/state', () => ({ page: { url: new URL('http://localhost/account/sign-out') } }));

const INVITE = '/organizer/invites/made-up-key';
const UNSURE = "We couldn't confirm that you're signed out.";

beforeEach(() => {
	vi.mocked(goto).mockClear();
	vi.mocked(afterNavigate).mockClear();
	logout.mockReset();
	logout.mockImplementation(async () => session.apply({ status: 'signed_out' }));
});
afterEach(() => {
	session.reset();
	(appPage.url as URL).search = '';
});

it('says that the sign out is not confirmed, also when the session could not be read', async () => {
	const screen = await render(SignOutPage);
	expect(session.status).toBe('unknown');
	await expect.element(screen.getByRole('alert').getByText(UNSURE)).toBeVisible();
	session.markSignOutUnconfirmed();
	await expect.element(screen.getByRole('alert').getByText(UNSURE)).toBeVisible();
	await expect
		.element(screen.getByRole('heading', { level: 1, name: 'Sign out' }))
		.toBeInTheDocument();
	expect(goto).not.toHaveBeenCalled();
});

it.each([
	['', '/account/login'],
	[`?next=${encodeURIComponent(INVITE)}`, `/account/login?next=${encodeURIComponent(INVITE)}`],
	['?next=%2Fmatches', '/account/login']
])('goes to Sign in, in its place, after a try that worked (%s)', async (search, to) => {
	(appPage.url as URL).search = search;
	session.markSignOutUnconfirmed();
	const screen = await render(SignOutPage);
	await screen.getByRole('button', { name: 'Try signing out again' }).click();
	await vi.waitFor(() => expect(goto).toHaveBeenCalledOnce());
	expect(vi.mocked(goto).mock.calls[0]).toEqual([
		to,
		expect.objectContaining({ replaceState: true })
	]);
	// No claim that it failed while Sign in opens.
	await expect.element(screen.getByText(UNSURE)).not.toBeInTheDocument();
});

it.each(['while it shows', 'before it opened'])(
	'goes to Sign in by itself when the session ended %s',
	async (when) => {
		(appPage.url as URL).search = `?next=${encodeURIComponent(INVITE)}`;
		session.apply({ status: 'signed_in', email: 'quill@example.com' });
		if (when === 'before it opened') session.expire(session.mark());
		await render(SignOutPage);
		if (when === 'while it shows') session.expire(session.mark());
		await vi.waitFor(() => expect(goto).toHaveBeenCalled());
		expect(vi.mocked(goto).mock.calls).toEqual([
			[`/account/login?next=${encodeURIComponent(INVITE)}`, { replaceState: true }]
		]);
	}
);

it('lets a player who is still signed in sign out', async () => {
	session.apply({ status: 'signed_in', email: 'quill@example.com' });
	const screen = await render(SignOutPage);
	await expect
		.element(screen.getByRole('alert').getByText("You're still signed in."))
		.toBeVisible();
	await screen.getByRole('button', { name: 'Sign out' }).click();
	await vi.waitFor(() => expect(goto).toHaveBeenCalledOnce());
	expect(vi.mocked(goto).mock.calls[0][0]).toBe('/account/login');
});

it('puts its own address back when Back left another one, so a reload stays here', async () => {
	const before = window.location.href;
	const at = (path: string) => window.history.replaceState(window.history.state, '', path);
	session.markSignOutUnconfirmed();
	await render(SignOutPage);
	const [arrived] = vi.mocked(afterNavigate).mock.calls[0] as unknown as [() => void];
	at('/account/sign-out');
	arrived();
	expect(goto).not.toHaveBeenCalled();
	at('/settings');
	arrived();
	at(before);
	expect(goto).toHaveBeenCalledOnce();
	const [to, options] = vi.mocked(goto).mock.calls[0];
	expect(String(to)).toBe('http://localhost/account/sign-out');
	expect(options).toMatchObject({ replaceState: true });
});
