/** An account with no password and no two-factor asks to change its email. Made-up data only. */
import { afterEach, expect, it, vi } from 'vitest';
import { noWayToConfirm } from '#lib/api/index.js';
import { session } from '#lib/features/auth/index.js';
import { EmailChangeStore } from './email-change.svelte';

afterEach(() => session.reset());

it('is told to set a password, and stays signed in', async () => {
	session.apply({ status: 'signed_in', email: 'player@example.com', passwordless: true });
	const onEnded = vi.fn();
	const store = new EmailChangeStore({
		request: () => Promise.reject(noWayToConfirm(401)),
		onEnded
	});
	expect(await store.send('new@example.com')).toBe(false);
	expect(store.problem).toContain('Set a password in Password and security');
	expect(onEnded).not.toHaveBeenCalled();
	expect(session.isSignedIn).toBe(true);
});
