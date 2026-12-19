/**
 * After a sign out the backend did not confirm (frontend#652), the session may still be there, so the
 * gate must not read the last player's code back into memory. Made-up addresses only.
 */
import { afterEach, expect, it, vi } from 'vitest';
import { createRawSnippet } from 'svelte';
import { render } from 'vitest-browser-svelte';
import { session } from '#lib/features/auth/index.js';
import { myCode } from './my-code.svelte.js';
import OwnCodeGate from './own-code-gate.svelte';

vi.mock('$app/navigation', () => ({ goto: vi.fn(), invalidateAll: vi.fn() }));

const children = createRawSnippet(() => ({ render: () => '<p>page</p>' }));
const pause = () => new Promise((resolve) => setTimeout(resolve, 50));

afterEach(() => {
	vi.restoreAllMocks();
	myCode.reset();
	session.reset();
});

it('does not ask for the code after a sign out that was not confirmed', async () => {
	const load = vi.spyOn(myCode, 'load').mockResolvedValue();
	session.apply({ status: 'signed_in', email: 'quill@example.com' });
	myCode.status = 'ready';
	await render(OwnCodeGate, { signedOut: 'Sign in.', children } as never);
	// As `logout()` and the layout's clean-up do it.
	session.beginSignOut();
	myCode.reset();
	session.markSignOutUnconfirmed();
	session.endSignOut();
	await pause();
	expect(load).not.toHaveBeenCalled();
});
