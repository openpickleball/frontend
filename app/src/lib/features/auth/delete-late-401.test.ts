/**
 * A 401 for a deletion that comes after another account signed in here (frontend#652). It belongs to
 * the first account, so the second one stays signed in. Made-up addresses only.
 */
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { createApi } from '#lib/api/index.js';
import { resetBootstrap } from './bootstrap';
import { deleteAccount } from './delete-account';
import { session } from './session.svelte';
import { onSignOut } from './sign-out';

const EMAIL = 'quill@example.com';
const NEXT = 'wren@example.com';

const json = (status: number, body: unknown) =>
	new Response(JSON.stringify(body), {
		status,
		headers: { 'Content-Type': 'application/json' }
	});

beforeEach(() => {
	resetBootstrap();
	session.reset();
	session.apply({ status: 'signed_in', email: EMAIL });
});
afterEach(() => {
	session.reset();
	resetBootstrap();
});

it('leaves the next account signed in, with nothing cleaned up', async () => {
	let deletions = 0;
	let answerLate = () => {};
	const api = createApi({
		baseUrl: 'http://localhost',
		fetch: async (input: RequestInfo | URL, init?: RequestInit) => {
			const request = new Request(input, init);
			if (request.url.includes('/accounts/me')) {
				if (++deletions === 1) throw new TypeError('made-up lost connection');
				await new Promise<void>((resolve) => (answerLate = resolve));
				return json(401, { code: 'unauthenticated', message: 'x', errors: [] });
			}
			return json(200, { status: 200, data: { user: { email: EMAIL } } });
		},
		getCookies: () => 'csrftoken=made-up; __Secure-csrftoken=made-up'
	});
	// The first try gets no answer, so a later 401 can mean that it worked.
	await expect(deleteAccount({ api })).rejects.toMatchObject({ kind: 'network' });
	const late = deleteAccount({ api }).then(
		() => 'resolved',
		() => 'rejected'
	);
	await vi.waitFor(() => expect(deletions).toBe(2));

	session.apply({ status: 'signed_out' });
	session.apply({ status: 'signed_in', email: NEXT });
	const cleanUp = vi.fn();
	const stop = onSignOut(cleanUp);
	answerLate();
	const ended = await late;
	stop();

	expect(session.email).toBe(NEXT);
	expect(session.accountDeleted).toBeNull();
	expect(cleanUp).not.toHaveBeenCalled();
	expect(ended).toBe('rejected');
});
