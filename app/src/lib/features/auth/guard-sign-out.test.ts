/**
 * After a sign out the backend did not confirm (frontend#652), no page but the sign-out page opens,
 * and the sign-out page goes to Sign in once nobody is signed in. Made-up keys only.
 */
import { describe, expect, it } from 'vitest';
import { afterSignOut, holdsLinkAddress, isBarePath, redirectFor } from './guard';

const SIGN_OUT = '/account/sign-out';
const INVITE = `/organizer/invites/${'made-up_key'.padEnd(43, '0')}`;
const CLUB_INVITE = `/clubs/invites/${'made-up_key'.padEnd(43, '0')}`;
const AUTHORIZE = '/oauth/authorize/?response_type=code&client_id=made-up&state=abc%2B%2F%3D';

const next = (to: string) => `?next=${encodeURIComponent(to)}`;
const at = (path: string) => {
	const url = new URL(path, 'http://localhost');
	return { pathname: url.pathname, search: url.search };
};

const UNCONFIRMED = { unconfirmed: true, read: true };
const UNREAD = { unconfirmed: false, read: false };
const KNOWN = { unconfirmed: false, read: true };

const LOGIN = '/account/login';

describe('afterSignOut', () => {
	it.each([
		['/', ''],
		['/settings', ''],
		['/players?q=quill', ''],
		[INVITE, next(INVITE)],
		[CLUB_INVITE, next(CLUB_INVITE)],
		[`${SIGN_OUT}${next(INVITE)}`, next(INVITE)],
		[`${SIGN_OUT}${next(CLUB_INVITE)}`, next(CLUB_INVITE)],
		[`/link/continue${next(AUTHORIZE)}`, next(AUTHORIZE)],
		['/link/consent?request=made-up', ''],
		[`${SIGN_OUT}${next('/matches')}`, ''],
		[`${SIGN_OUT}${next('https://evil.example/')}`, '']
	])('on %s carries "%s" along, confirmed or not', (from, query) => {
		expect(afterSignOut(at(from), true)).toEqual({
			confirmed: LOGIN + query,
			unconfirmed: SIGN_OUT + query
		});
	});

	it('stays on the consent page without a request, which says both itself', () => {
		const consent = '/link/consent';
		expect(afterSignOut(at(consent), true)).toEqual({ confirmed: consent, unconfirmed: consent });
	});

	it.each([
		[INVITE, LOGIN + next(INVITE), SIGN_OUT + next(INVITE)],
		[CLUB_INVITE, LOGIN + next(CLUB_INVITE), SIGN_OUT + next(CLUB_INVITE)],
		[`/link/continue${next(AUTHORIZE)}`, LOGIN, SIGN_OUT + next(AUTHORIZE)],
		['/link/consent', LOGIN, SIGN_OUT]
	])('takes only an invite along to Sign in from %s, for no page of its own', (from, yes, no) => {
		expect(afterSignOut(at(from), false)).toEqual({ confirmed: yes, unconfirmed: no });
	});
});

describe('while a sign out is not confirmed', () => {
	it.each([
		'/',
		'/matches',
		'/settings',
		'/players',
		'/players/P-AAAA-BBBB',
		'/account/login',
		'/account/signup',
		'/account/password/reset',
		'/account/verify-email/made-up',
		'/account/sessions',
		'/link/continue',
		'/link/consent?request=made-up'
	])('%s goes to the sign-out page', (path) => {
		expect(redirectFor(at(path), false, UNCONFIRMED)).toBe(SIGN_OUT);
	});

	it.each([INVITE, CLUB_INVITE])(
		'keeps %s, on its page or on the way to Sign in with it',
		(invite) => {
			for (const path of [invite, `/account/login${next(invite)}`]) {
				expect(redirectFor(at(path), false, UNCONFIRMED), path).toBe(SIGN_OUT + next(invite));
			}
		}
	);

	it('leaves the sign-out page and the ended consent page alone: each says it itself', () => {
		for (const path of [SIGN_OUT, SIGN_OUT + next(INVITE), '/link/consent']) {
			expect(redirectFor(at(path), false, UNCONFIRMED), path).toBeNull();
		}
	});
});

describe('the sign-out page with nothing unconfirmed, as after a reload', () => {
	it('stays for a player who is still signed in', () => {
		expect(redirectFor(at(SIGN_OUT), true, KNOWN)).toBeNull();
	});

	it('stays when the session could not be read', () => {
		expect(redirectFor(at(SIGN_OUT), false, UNREAD)).toBeNull();
	});

	it.each([
		[SIGN_OUT, '/account/login'],
		[`${SIGN_OUT}/`, '/account/login'],
		[SIGN_OUT + next(INVITE), `/account/login${next(INVITE)}`],
		[SIGN_OUT + next(AUTHORIZE), `/account/login${next(AUTHORIZE)}`],
		[SIGN_OUT + next('/matches'), '/account/login']
	])('goes from %s to Sign in once nobody is signed in', (from, to) => {
		expect(redirectFor(at(from), false, KNOWN)).toBe(to);
		expect(redirectFor(at(from), false)).toBe(to);
	});
});

it('ends on one page from every page in every state, with no loop', () => {
	const pages = [
		'/',
		'/settings',
		'/players',
		'/account/login',
		`/account/login${next(INVITE)}`,
		`/account/login${next(AUTHORIZE)}`,
		SIGN_OUT,
		`${SIGN_OUT}/`,
		SIGN_OUT + next(INVITE),
		SIGN_OUT + next(AUTHORIZE),
		INVITE,
		SIGN_OUT + next(CLUB_INVITE),
		CLUB_INVITE,
		'/link/consent',
		'/link/consent?request=made-up',
		`/link/continue${next(AUTHORIZE)}`
	];
	for (const page of pages) {
		for (const signedIn of [true, false]) {
			for (const signOut of [UNCONFIRMED, UNREAD, KNOWN]) {
				if (signedIn && signOut !== KNOWN) continue;
				let here = page;
				let hops = 0;
				for (let to = redirectFor(at(here), signedIn, signOut); to; hops++) {
					expect(hops, `${page} ${JSON.stringify(signOut)}`).toBeLessThan(3);
					here = to;
					to = redirectFor(at(here), signedIn, signOut);
				}
			}
		}
	}
});

it('is an account page with no nav, and its invite must not stay in the history', () => {
	expect(isBarePath(SIGN_OUT)).toBe(true);
	expect(holdsLinkAddress(at(SIGN_OUT + next(INVITE)))).toBe(true);
	expect(holdsLinkAddress(at(SIGN_OUT))).toBe(false);
});
