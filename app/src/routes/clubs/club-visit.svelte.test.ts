/** `/clubs/{code}` (frontend#993): the welcome, or a new club page for each club and account. */
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import { session } from '#lib/features/auth/index.js';

const at = vi.hoisted(() => ({ url: new URL('http://localhost/clubs/C-JNPR-4CRG') }));
vi.mock('$app/state', () => ({ page: at, navigating: { to: null, type: null } }));
vi.mock('$app/navigation', () => ({ goto: vi.fn(async () => {}), afterNavigate: vi.fn() }));

let made = 0;
vi.mock('#lib/features/clubs/index.js', async (actual) => {
	const Stub = (await import('../players/[code]/page-stub.test.svelte')).default;
	return {
		...(await actual<object>()),
		ClubPage: (anchor: unknown, props: { code: string }) =>
			Stub(anchor as never, { kind: `Club ${++made}`, code: props.code })
	};
});
const { default: Page } = await import('./[code]/+page.svelte');

const CODE = 'C-JNPR-4CRG';
beforeEach(() => {
	made = 0;
	session.apply({ status: 'signed_in', email: 'warden@example.com' });
});
afterEach(async () => {
	await cleanup();
	session.reset();
});

it('welcomes a visitor, with both ways back to the club, and makes no club page', async () => {
	session.reset();
	await render(Page, { params: { code: CODE }, data: { welcome: true } } as never);
	await expect
		.element(page.getByText('Club pages are only for signed-in players.', { exact: false }))
		.toBeVisible();
	const next = `?next=${encodeURIComponent(`/clubs/${CODE}`)}`;
	await expect
		.element(page.getByRole('link', { name: 'Sign in' }))
		.toHaveAttribute('href', `/account/login${next}`);
	await expect
		.element(page.getByRole('link', { name: 'Create account' }))
		.toHaveAttribute('href', `/account/signup${next}`);
	expect(made).toBe(0);
});

it('mounts a new page for another club and for another account', async () => {
	const screen = await render(Page, { params: { code: CODE }, data: { welcome: false } } as never);
	await expect.element(page.getByText(`Club 1 page for ${CODE}`)).toBeVisible();
	await screen.rerender({ params: { code: 'C-TEST-0002' } } as never);
	await expect.element(page.getByText('Club 2 page for C-TEST-0002')).toBeVisible();
	session.apply({ status: 'signed_in', email: 'someone-else@example.com' });
	await expect.element(page.getByText('Club 3 page for C-TEST-0002')).toBeVisible();
});

it('keeps the page through a sign out, until the app leaves it', async () => {
	await render(Page, { params: { code: CODE }, data: { welcome: false } } as never);
	await expect.element(page.getByText(`Club 1 page for ${CODE}`)).toBeVisible();
	session.apply({ status: 'signed_out' });
	await new Promise((resolve) => setTimeout(resolve, 50));
	await expect.element(page.getByText(`Club 1 page for ${CODE}`)).toBeVisible();
	expect(made).toBe(1);
});
