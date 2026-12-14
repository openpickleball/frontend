/**
 * "Not you? Sign out" on an invite when the backend never confirmed it (frontend#517): the session
 * may still be there, so the page must not go on as if it had worked. Made-up values only.
 */
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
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

const UNSURE = "We couldn't confirm that you're signed out.";
const TO_SIGN_IN = [
	`/account/login?next=${encodeURIComponent('/organizer/invites/made-up-key')}`,
	{ replaceState: true }
];

beforeEach(() => {
	vi.mocked(goto).mockClear();
	session.apply({ status: 'signed_in', email: 'player@example.com' });
	session.organizers = [];
	myCode.status = 'ready';
	// The real one forgets the session on this device first, whatever the answer.
	logout.mockReset().mockImplementation(async () => {
		session.apply({ status: 'signed_out' });
		throw new Error('no answer');
	});
});
afterEach(() => {
	myCode.reset();
	session.reset();
});

it('says so and stays, then goes to Sign in with the invite once it worked', async () => {
	const screen = await render(Page, { params: { key: 'made-up-key' } } as never);
	await screen.getByRole('button', { name: 'Sign out', exact: true }).click();
	await expect.element(screen.getByText(UNSURE)).toBeVisible();
	await vi.waitFor(() => expect(document.activeElement?.textContent).toContain(UNSURE));
	await expect
		.element(screen.getByRole('heading', { level: 1, name: 'Organizer invite' }))
		.toBeVisible();
	// There is no app to go back to here.
	expect(screen.container.textContent).not.toContain('go back to the app');
	expect(screen.getByRole('button', { name: 'Accept invite' }).elements()).toHaveLength(0);
	expect(goto).not.toHaveBeenCalled();

	const again = screen.getByRole('button', { name: 'Try signing out again' });
	await again.click();
	await vi.waitFor(() => expect(logout).toHaveBeenCalledTimes(2));
	await expect.element(screen.getByText(UNSURE)).toBeVisible();
	expect(goto).not.toHaveBeenCalled();

	logout.mockResolvedValue();
	await again.click();
	await vi.waitFor(() => expect(vi.mocked(goto).mock.calls).toEqual([TO_SIGN_IN]));
});
