/**
 * After a reload that got no answer about the session (frontend#652), the page that says a sign out
 * is not confirmed stays the only way on, until a try works. Made-up values only.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { isRedirect } from '@sveltejs/kit';
import { bootstrap } from './services';
import { enforceGuard, session } from './index';

vi.mock('./services.js', async (importOriginal) => ({
	...(await importOriginal<Record<string, unknown>>()),
	bootstrap: vi.fn(async () => {})
}));

/** Where the guard sends a visit, or null. */
async function sentTo(pathname: string, search = ''): Promise<string | null> {
	try {
		await enforceGuard({ pathname, search });
		return null;
	} catch (cause) {
		if (isRedirect(cause)) return cause.location;
		throw cause;
	}
}

beforeEach(() => {
	session.reset();
	// The connection is back for the second read, and the session is still there.
	vi.mocked(bootstrap)
		.mockReset()
		.mockResolvedValueOnce(undefined)
		.mockImplementation(async () => {
			// As the real one: it reads nothing while a sign out is not confirmed.
			if (!session.signOutUnconfirmed) {
				session.apply({ status: 'signed_in', email: 'quill@example.com' });
			}
		});
});
afterEach(() => session.reset());

describe('a page that says a sign out is not confirmed, with the session not read', () => {
	it.each(['/account/sign-out', '/link/consent'])(
		'%s keeps every other page closed',
		async (at) => {
			expect(await sentTo(at)).toBeNull();
			expect(session.signOutUnconfirmed).toBe(true);
			for (const path of ['/', '/account/login', '/matches', '/players']) {
				expect(await sentTo(path), path).toBe('/account/sign-out');
			}
		}
	);
});

it('any other page is no sign out, so it goes to Sign in as before', async () => {
	expect(await sentTo('/matches')).toBe('/account/login?next=%2Fmatches');
	expect(session.signOutUnconfirmed).toBe(false);
});

it('a link request in the address is no sign out either', async () => {
	expect(await sentTo('/link/consent', '?request=made-up')).toMatch(/^\/account\/login\?next=/);
	expect(session.signOutUnconfirmed).toBe(false);
});
