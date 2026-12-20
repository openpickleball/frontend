/**
 * While a sign out is not confirmed (frontend#652), the guard keeps the place to go on to after the
 * next sign in, in memory only, and forgets it once that state is over. Made-up values only.
 */
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { isRedirect } from '@sveltejs/kit';
import { enforceGuard, session } from './index';

vi.mock('./services.js', async (importOriginal) => ({
	...(await importOriginal<Record<string, unknown>>()),
	bootstrap: vi.fn(async () => {})
}));

const INVITE = '/organizer/invites/made-up-key';
const CLUB_INVITE = '/clubs/invites/made-up-key';
const OTHER = '/organizer/invites/made-up-other';
const AUTHORIZE = '/oauth/authorize/?client_id=made-up&state=abc%2B';
const at = (next: string) => `/account/sign-out?next=${encodeURIComponent(next)}`;

/** Where the guard sends a visit, or null. */
async function sentTo(address: string): Promise<string | null> {
	const { pathname, search } = new URL(address, 'http://localhost');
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
	session.markSignOutUnconfirmed();
});
afterEach(() => session.reset());

it.each([INVITE, CLUB_INVITE, AUTHORIZE])(
	'keeps %s on the way back from any page',
	async (next) => {
		expect(await sentTo(at(next))).toBeNull();
		for (const path of ['/', '/matches', '/account/login', '/account/sign-out']) {
			expect(await sentTo(path), path).toBe(at(next));
		}
		// Another lost try is still the same sign out.
		session.markSignOutUnconfirmed();
		expect(await sentTo('/')).toBe(at(next));
	}
);

it('a place in the address comes first, and is the one kept from then on', async () => {
	await sentTo(at(INVITE));
	expect(await sentTo(OTHER)).toBe(at(OTHER));
	expect(await sentTo(at(OTHER))).toBeNull();
	expect(await sentTo('/')).toBe(at(OTHER));
});

it.each([
	['a confirmed sign out', () => session.apply({ status: 'signed_out' })],
	['a sign in', () => session.apply({ status: 'signed_in', email: 'quill@example.com' })]
])('is forgotten after %s', async (_, end) => {
	await sentTo(at(INVITE));
	end();
	session.markSignOutUnconfirmed();
	expect(await sentTo('/')).toBe('/account/sign-out');
});
