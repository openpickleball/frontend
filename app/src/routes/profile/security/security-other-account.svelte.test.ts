/**
 * Password and security when the account changes while the page stays open: nothing of the last
 * account's stays (review finding 6, frontend#765). Made-up data only.
 */
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { session } from '#lib/features/auth/index.js';
import Page from './+page.svelte';

vi.mock('$app/navigation', () => ({ goto: vi.fn(), invalidateAll: vi.fn() }));

const FIRST = 'first@example.com';
const SECOND = 'second@example.com';
const PASSWORD = 'a-fresh-mock-pass-42';

/** The account the cookie belongs to, and what it has. */
let account: { email: string; hasPassword: boolean; methods: string[] };
/** The addresses a reset link was asked for. */
let asked: string[];

beforeEach(() => {
	asked = [];
	vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
		const request = new Request(input, init);
		const answer = (data: unknown) => Response.json({ status: 200, data });
		const user = { email: account.email, has_usable_password: account.hasPassword };
		// Read before a change, for the CSRF cookie. It offers no provider.
		if (request.url.endsWith('/config')) return answer({});
		if (request.url.endsWith('/auth/session')) return answer({ user });
		if (request.url.endsWith('/account/authenticators')) {
			return answer(account.methods.map((type) => ({ type })));
		}
		if (request.url.endsWith('/auth/password/request')) {
			asked.push(((await request.json()) as { email: string }).email);
			return answer({});
		}
		if (request.url.endsWith('/account/password/change')) return answer({ user });
		return new Promise<Response>(() => {});
	});
});
afterEach(() => {
	vi.restoreAllMocks();
	session.reset();
});

function signedIn(as: typeof account) {
	account = as;
	session.apply({
		status: 'signed_in',
		email: as.email,
		...(as.hasPassword ? {} : { passwordless: true })
	});
}

it("drops the last account's link notice, and the button works for the new one", async () => {
	signedIn({ email: FIRST, hasPassword: false, methods: [] });
	const screen = await render(Page);
	const send = screen.getByRole('button', { name: 'Email me a link' });
	await send.click();
	await expect.element(screen.getByText(`We sent a link to ${FIRST}.`)).toBeVisible();
	signedIn({ email: SECOND, hasPassword: false, methods: [] });
	await expect.poll(() => screen.getByText(`We sent a link to ${FIRST}.`).elements()).toEqual([]);
	await send.click();
	await expect.element(screen.getByText(`We sent a link to ${SECOND}.`)).toBeVisible();
	expect(asked).toEqual([FIRST, SECOND]);
});

it('drops the passwords typed for the last account', async () => {
	signedIn({ email: FIRST, hasPassword: true, methods: [] });
	const screen = await render(Page);
	const next = screen.getByLabelText('New password', { exact: true });
	await next.fill(PASSWORD);
	signedIn({ email: SECOND, hasPassword: true, methods: [] });
	await expect.element(next).toHaveValue('');
});

it('keeps the notice and its focus after a first password, which the same account set', async () => {
	signedIn({ email: FIRST, hasPassword: false, methods: ['totp'] });
	const screen = await render(Page);
	await screen.getByLabelText('New password', { exact: true }).fill(PASSWORD);
	await screen.getByLabelText('Confirm new password', { exact: true }).fill(PASSWORD);
	await screen.getByRole('button', { name: 'Set password' }).click();
	const done = screen.getByText('Password set. Your other signed-in devices were signed out.');
	await expect.element(done).toBeVisible();
	expect(document.activeElement?.contains(done.element())).toBe(true);
	expect(document.activeElement).not.toBe(document.body);
});
