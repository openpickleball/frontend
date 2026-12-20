/**
 * The invite page with nobody signed in (frontend#517). The guard normally keeps that from
 * happening. But a session can end while the way from Sign in to the invite still loads: the guard
 * then runs for Sign in, which is fine, and the page opens signed out with nothing on its way. So the
 * page goes to Sign in with its invite itself. Made-up values only.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { goto } from '$app/navigation';
import { session } from '#lib/features/auth/index.js';
import { myCode } from '#lib/features/players/index.js';
import Page from './+page.svelte';

vi.mock('$app/navigation', () => ({
	goto: vi.fn(async () => {}),
	invalidateAll: vi.fn(async () => {}),
	afterNavigate: vi.fn()
}));
const { logout } = vi.hoisted(() => ({ logout: vi.fn<() => Promise<void>>() }));
vi.mock('#lib/features/auth/services.js', async (importOriginal) => ({
	...(await importOriginal<Record<string, unknown>>()),
	logout
}));

const EMAIL = 'player@example.com';
const TO_SIGN_IN = [
	`/account/login?next=${encodeURIComponent('/organizer/invites/made-up-key')}`,
	expect.objectContaining({ replaceState: true })
];
const TO_SIGN_OUT = [
	`/account/sign-out?next=${encodeURIComponent('/organizer/invites/made-up-key')}`,
	expect.objectContaining({ replaceState: true })
];
const open = () => render(Page, { params: { key: 'made-up-key' } } as never);
const pause = () => new Promise((resolve) => setTimeout(resolve, 100));
const went = () => vi.mocked(goto).mock.calls;

beforeEach(() => {
	vi.mocked(goto).mockClear();
	logout.mockReset();
	session.reset();
	myCode.status = 'ready';
});
afterEach(() => {
	myCode.reset();
	session.reset();
});

describe('goes to Sign in with the invite, once', () => {
	it('when it opens signed out', async () => {
		session.expire(session.mark());
		await open();
		await pause();
		expect(went()).toEqual([TO_SIGN_IN]);
	});

	it('each time the session ends here', async () => {
		session.apply({ status: 'signed_in', email: EMAIL });
		const screen = await open();
		session.expire(session.mark());
		await pause();
		expect(went()).toEqual([TO_SIGN_IN]);
		session.apply({ status: 'signed_in', email: EMAIL });
		await expect.element(screen.getByRole('button', { name: 'Accept invite' })).toBeVisible();
		expect(went()).toHaveLength(1);
		session.expire(session.mark());
		await pause();
		expect(went()).toEqual([TO_SIGN_IN, TO_SIGN_IN]);
	});
});

it('goes to the sign-out page instead after a sign out that was not confirmed', async () => {
	session.markSignOutUnconfirmed();
	await open();
	await pause();
	expect(went()).toEqual([TO_SIGN_OUT]);
});

describe('stays', () => {
	it('while nobody knows who is signed in', async () => {
		await open();
		await pause();
		expect(went()).toEqual([]);
	});

	it.each([
		['worked', true],
		['was not confirmed', false]
	])('while a sign out from this page is out, and then goes once when it %s', async (_, works) => {
		let answer!: () => void;
		logout.mockImplementation(async () => {
			session.apply({ status: 'signed_out' });
			await new Promise<void>((resolve) => (answer = resolve));
			if (works) return;
			session.markSignOutUnconfirmed();
			throw new Error('no answer');
		});
		session.apply({ status: 'signed_in', email: EMAIL });
		const screen = await open();
		await screen.getByRole('button', { name: 'Sign out', exact: true }).click();
		await pause();
		expect(went()).toEqual([]);
		answer();
		await pause();
		expect(went()).toEqual([works ? TO_SIGN_IN : TO_SIGN_OUT]);
	});
});
