/**
 * A player's profile in `next` (frontend#896). It goes along between Sign in and Create account, built
 * again from its code, and never across a sign out. Made-up codes only.
 */
import { describe, expect, it } from 'vitest';
import { buildCode } from '#lib/domain/index.js';
import {
	afterSignOut,
	holdsLinkAddress,
	keepAuthorizeNext,
	keepNext,
	profileNext,
	redirectFor,
	signOutNext
} from './guard';

const CODE = buildCode('player', 'QQQ7777');
const PROFILE = `/players/${CODE}`;
const INVITE = `/organizer/invites/${'made-up_key'.padEnd(43, '0')}`;
const AUTHORIZE = '/oauth/authorize/?client_id=made-up&state=abc%2B%2F%3D';

const search = (next: string) => new URLSearchParams({ next });
const at = (pathname: string, next?: string) => ({
	pathname,
	search: next === undefined ? '' : `?${search(next)}`
});
const query = (next: string) => `?next=${encodeURIComponent(next)}`;

/** The last character is the check, so another one there can't be right. */
const BAD_CHECK = CODE.slice(0, -1) + (CODE.endsWith('0') ? '1' : '0');

const REFUSED = [
	`https://evil.example${PROFILE}`,
	`http://open.invalid.evil.example${PROFILE}`,
	`//evil.example${PROFILE}`,
	`///evil.example${PROFILE}`,
	`/\\evil.example${PROFILE}`,
	`\\\\evil.example${PROFILE}`,
	`/..//evil.example${PROFILE}`,
	`/\t/evil.example${PROFILE}`,
	`/players/\n${CODE}`,
	`/players/\u0000${CODE}`,
	`javascript:alert(1)//players/${CODE}`,
	`data:text/html,${PROFILE}`,
	`players/${CODE}`,
	`/players//${CODE}`,
	`/players/\\${CODE}`,
	'/players/%2F%2Fevil.example',
	'/players/%5Cevil.example',
	`/players/%2e%2e/${CODE}`,
	`/players/${CODE}/../../account/login`,
	`/players/${CODE.replaceAll('-', '%2D')}`,
	`/players/${CODE.replaceAll('-', '%20')}`,
	`/players/${CODE}%00`,
	`/players/${CODE}//`,
	`/players/${CODE}/%2F`,
	`/players/${CODE}\\`,
	`/players/${CODE}/insights`,
	`/players/${CODE}/compare`,
	`/players/${CODE}/matches`,
	`/Players/${CODE}`,
	`/x${PROFILE}`,
	`/record?next=${PROFILE}`,
	`/record#${PROFILE}`,
	'/players',
	'/players/',
	'/players?q=quill',
	`/players/${BAD_CHECK}`,
	`/players/${buildCode('match', 'QQQ77777777')}`,
	`/players/${CODE.replaceAll('Q', 'é')}`,
	`/players/${'-'.repeat(64)}${CODE}`,
	`${PROFILE}?x=${'a'.repeat(2100)}`,
	'/matches',
	'/',
	''
];

describe('profileNext', () => {
	it.each([
		PROFILE,
		`/players/${CODE.toLowerCase()}`,
		`/players/${CODE.replaceAll('-', '')}`,
		`/players/${CODE.slice(2)}`,
		`${PROFILE}?preview=1&format=singles`,
		`${PROFILE}#ratings`,
		`${PROFILE}/`,
		`${PROFILE}/?preview=1`,
		`${PROFILE}?next=//evil.example`,
		`${PROFILE}?next=${encodeURIComponent('/account/login?next=https://evil.example')}`,
		`/x/../players/${CODE}`
	])('builds the address again from the code: %j', (next) => {
		expect(profileNext(next)).toBe(PROFILE);
	});

	it.each(REFUSED)('refuses %j', (next) => {
		expect(profileNext(next)).toBeNull();
		expect(keepNext('/account/signup', search(next))).toBe('/account/signup');
	});

	it('refuses a missing value', () => {
		expect(profileNext(null)).toBeNull();
		expect(profileNext(undefined)).toBeNull();
	});
});

describe('keepNext', () => {
	it.each(['/account/login', '/account/signup'])('carries only the built address to %s', (path) => {
		const typed = `/players/${CODE.toLowerCase()}?next=//evil.example#x`;
		expect(keepNext(path, search(typed))).toBe(path + query(PROFILE));
	});

	it('leaves a profile out when asked, and nothing else', () => {
		const keep = (next: string) => keepNext('/account/signup', search(next), { profile: false });
		expect(keep(PROFILE)).toBe('/account/signup');
		expect(keep(INVITE)).toBe(`/account/signup${query(INVITE)}`);
		expect(keep(AUTHORIZE)).toBe(`/account/signup${query(AUTHORIZE)}`);
	});

	it.each([INVITE, AUTHORIZE])('carries %s as keepAuthorizeNext does', (next) => {
		expect(keepNext('/account/signup', search(next))).toBe(
			keepAuthorizeNext('/account/signup', search(next))
		);
	});
});

describe('a sign out carries no profile', () => {
	const PLACES = [
		at(PROFILE),
		at('/account/login', PROFILE),
		at('/account/signup', PROFILE),
		at('/account/sign-out', PROFILE)
	];

	it.each(PLACES)('from $pathname, search "$search", confirmed or not', (url) => {
		expect(signOutNext(url)).toBeNull();
		for (const own of [true, false]) {
			expect(afterSignOut(url, own)).toEqual({
				confirmed: '/account/login',
				unconfirmed: '/account/sign-out'
			});
		}
	});

	it.each(PLACES.slice(0, 3))(
		'from $pathname, search "$search" while one is not confirmed',
		(url) => {
			expect(redirectFor(url, false, { unconfirmed: true, read: true })).toBe('/account/sign-out');
		}
	);

	it('from the sign-out page to Sign in', () => {
		expect(redirectFor(at('/account/sign-out', PROFILE), false)).toBe('/account/login');
	});
});

it.each(['/account/login', '/account/signup'])(
	'a signed-in player on %s goes home, not to a profile someone else was on the way to',
	(path) => {
		expect(redirectFor(at(path, PROFILE), true)).toBe('/');
	}
);

it('is no secret, so its address stays in the history', () => {
	expect(holdsLinkAddress(at(PROFILE))).toBe(false);
	expect(holdsLinkAddress(at('/account/login', PROFILE))).toBe(false);
});
