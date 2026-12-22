/**
 * Password and security for a player with no password while two-factor is not known: neither way to
 * set one shows, since each is wrong for the other kind of account (review finding 3, frontend#765).
 * Made-up data only.
 */
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { session } from '#lib/features/auth/index.js';
import Page from './+page.svelte';

vi.mock('$app/navigation', () => ({ goto: vi.fn(), invalidateAll: vi.fn() }));

const EMAIL = 'tamsin.vale@example.com';

/** The kinds of two-factor the backend lists. Null: the read fails. */
let methods: string[] | null;
let reads: number;

beforeEach(() => {
	methods = null;
	reads = 0;
	vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
		const url = input instanceof Request ? input.url : String(input);
		if (!url.endsWith('/account/authenticators')) return new Promise<Response>(() => {});
		reads++;
		return methods === null
			? new Response(null, { status: 500 })
			: Response.json({ status: 200, data: methods.map((type) => ({ type })) });
	});
});
afterEach(() => {
	vi.restoreAllMocks();
	session.reset();
});

type Screen = Awaited<ReturnType<typeof render>>;
const byEmail = (screen: Screen) => screen.getByRole('button', { name: 'Email me a link' });
const here = (screen: Screen) => screen.getByRole('button', { name: 'Set password' });
const open = () => {
	session.apply({ status: 'signed_in', email: EMAIL, passwordless: true });
	return render(Page);
};

it('says that it could not check, and then offers the right way', async () => {
	const screen = await open();
	const again = screen.getByRole('button', { name: 'Try again' });
	await expect.element(again).toBeVisible();
	expect(byEmail(screen).elements()).toHaveLength(0);
	expect(here(screen).elements()).toHaveLength(0);
	methods = ['totp'];
	await again.click();
	await expect.element(here(screen)).toBeVisible();
	expect(byEmail(screen).elements()).toHaveLength(0);
});

it('reads it by itself, once', async () => {
	methods = [];
	const screen = await open();
	await expect.element(byEmail(screen)).toBeVisible();
	expect(reads).toBe(1);
});

it('changes nothing for an account with a password, and makes no call', async () => {
	session.apply({ status: 'signed_in', email: EMAIL });
	const screen = await render(Page);
	await expect.element(screen.getByRole('button', { name: 'Change password' })).toBeVisible();
	expect(reads).toBe(0);
});
