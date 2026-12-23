/** Who gets the welcome at a player's link, and who goes to Sign in (frontend#897). Made-up values only. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { isRedirect } from '@sveltejs/kit';
import { buildCode } from '#lib/domain/index.js';
import { bootstrap } from './services';
import { session, welcomeVisitor } from './index';

vi.mock('./services.js', async (importOriginal) => ({
	...(await importOriginal<Record<string, unknown>>()),
	bootstrap: vi.fn(async () => {})
}));

const PROFILE = `/players/${buildCode('player', 'QQQ7777')}`;
const EMAIL = 'quill@example.com';

/** True for the welcome, false for a signed-in player, or where the visit goes. */
async function visit(pathname = PROFILE, search = ''): Promise<boolean | string> {
	try {
		return await welcomeVisitor({ pathname, search });
	} catch (cause) {
		if (isRedirect(cause)) return cause.location;
		throw cause;
	}
}

beforeEach(() => {
	session.reset();
	vi.mocked(bootstrap).mockReset().mockResolvedValue(undefined);
});
afterEach(() => session.reset());

it('waits for the session, then welcomes a visitor who is signed out', async () => {
	vi.mocked(bootstrap).mockImplementation(async () => session.apply({ status: 'signed_out' }));
	expect(await visit()).toBe(true);
	expect(await visit('/players/hello')).toBe(true);
});

it('lets a signed-in player through', async () => {
	vi.mocked(bootstrap).mockImplementation(async () =>
		session.apply({ status: 'signed_in', email: EMAIL })
	);
	expect(await visit()).toBe(false);
});

it('welcomes nobody after a sign out here, until a player signs in or the page loads again', async () => {
	const signIn = `/account/login?next=${encodeURIComponent(PROFILE)}`;
	session.apply({ status: 'signed_in', email: EMAIL });
	session.markSignedOut();
	expect(await visit()).toBe(signIn);
	// Nor after a later answer that nobody is signed in, or a sign up that was given up.
	session.apply({ status: 'signed_out' });
	expect(await visit()).toBe(signIn);
	session.apply({ status: 'pending_verification' });
	session.clearPending();
	expect(await visit()).toBe(signIn);

	session.apply({ status: 'signed_in', email: EMAIL });
	expect(await visit()).toBe(false);
	expect(session.signedOutHere).toBe(false);

	session.markSignedOut();
	session.reset();
	session.apply({ status: 'signed_out' });
	expect(await visit()).toBe(true);
});

describe('goes to Sign in, which has something to say', () => {
	it.each<[string, () => void]>([
		['the session could not be read', () => {}],
		[
			'the session ended while the app was open',
			() => {
				session.apply({ status: 'signed_in', email: EMAIL });
				session.expire(session.mark());
			}
		],
		['an email waits to be verified', () => session.apply({ status: 'pending_verification' })],
		[
			'a sign in waits for its code',
			() => session.apply({ status: 'pending_mfa', types: ['totp'] })
		],
		[
			'a sign in took too long over its code',
			() => {
				session.apply({ status: 'signed_out' });
				session.mfaTimedOut = true;
			}
		],
		['the account was deleted', () => session.markDeleted()],
		['the account may have been deleted', () => session.markDeleted('maybe')],
		// The layout's guard then sends the visit to the sign-out page.
		['a sign out is not confirmed', () => session.markSignOutUnconfirmed()]
	])('%s', async (_name, set) => {
		set();
		expect(await visit(PROFILE, '?format=singles')).toBe(
			`/account/login?next=${encodeURIComponent(`${PROFILE}?format=singles`)}`
		);
	});
});
