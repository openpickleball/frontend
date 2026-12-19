/**
 * Accept on an organizer's invite while a sign out is under way (frontend#652). It is held for the
 * card's own sign out, as the other buttons are. For another one, such as the terms notice's, it
 * stays, and the account check refuses. Made-up values only.
 */
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { session } from '#lib/features/auth/index.js';
import { myCode } from '#lib/features/players/index.js';
import AcceptInvite from './accept-invite.svelte';

vi.mock('$app/navigation', () => ({ goto: vi.fn(async () => {}), invalidateAll: vi.fn() }));
const { logout } = vi.hoisted(() => ({ logout: vi.fn<() => Promise<void>>() }));
vi.mock('#lib/features/auth/services.js', async (importOriginal) => ({
	...(await importOriginal<Record<string, unknown>>()),
	logout
}));

let finish: () => void;

beforeEach(() => {
	// As the real one: under way until it is answered.
	logout.mockReset().mockImplementation(async () => {
		session.beginSignOut();
		await new Promise<void>((resolve) => (finish = resolve));
		session.apply({ status: 'signed_out' });
		session.endSignOut();
	});
	session.apply({ status: 'signed_in', email: 'quill@example.com' });
	session.organizers = [];
	myCode.status = 'ready';
});
afterEach(() => {
	myCode.reset();
	session.reset();
});

it("is held for the card's own sign out only", async () => {
	const screen = await render(AcceptInvite, { inviteKey: 'made-up-key' });
	const accept = screen.getByRole('button', { name: 'Accept invite' });
	session.beginSignOut();
	await expect
		.element(screen.getByRole('button', { name: 'Sign out' }))
		.toHaveAttribute('aria-busy', 'true');
	await expect.element(accept).toHaveAttribute('aria-disabled', 'false');
	session.endSignOut();

	await screen.getByRole('button', { name: 'Sign out' }).click();
	await expect.element(accept).toHaveAttribute('aria-disabled', 'true');
	finish();
});
