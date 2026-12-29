/**
 * A club's page (frontend#993): which addresses under `/clubs` a signed-out visitor may open, and the
 * page in `next`. As a player's profile, it goes along between Sign in and Create account, built again
 * from its code, and never across a sign out. Made-up codes only.
 */
import { describe, expect, it } from 'vitest';
import { buildCode } from '#lib/domain/index.js';
import {
	afterSignOut,
	holdsLinkAddress,
	isBarePath,
	isGuardedPath,
	keepAuthorizeNext,
	keepNext,
	clubNext,
	redirectFor,
	sharedPage,
	signOutNext
} from './guard';

const CODE = buildCode('club', 'QQQ7777');
const CLUB = `/clubs/${CODE}`;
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
	`https://evil.example${CLUB}`,
	`http://open.invalid.evil.example${CLUB}`,
	`//evil.example${CLUB}`,
	`///evil.example${CLUB}`,
	`/\\evil.example${CLUB}`,
	`\\\\evil.example${CLUB}`,
	`/..//evil.example${CLUB}`,
	`/\t/evil.example${CLUB}`,
	`/clubs/\n${CODE}`,
	`/clubs/\u0000${CODE}`,
	`javascript:alert(1)//clubs/${CODE}`,
	`data:text/html,${CLUB}`,
	`players/${CODE}`,
	`/clubs//${CODE}`,
	`/clubs/\\${CODE}`,
	'/clubs/%2F%2Fevil.example',
	'/clubs/%5Cevil.example',
	`/clubs/%2e%2e/${CODE}`,
	`/clubs/${CODE}/../../account/login`,
	`/clubs/${CODE.replaceAll('-', '%2D')}`,
	`/clubs/${CODE.replaceAll('-', '%20')}`,
	`/clubs/${CODE}%00`,
	`/clubs/${CODE}//`,
	`/clubs/${CODE}/%2F`,
	`/clubs/${CODE}\\`,
	`/clubs/${CODE}/manage`,
	`/clubs/${CODE}/admins`,
	`/clubs/${CODE}/organizers`,
	`/Clubs/${CODE}`,
	`/x${CLUB}`,
	`/record?next=${CLUB}`,
	`/record#${CLUB}`,
	'/clubs',
	'/clubs/',
	'/clubs/new',
	'/clubs/invites',
	`/clubs/${BAD_CHECK}`,
	`/clubs/${buildCode('player', 'QQQ7777')}`,
	`/clubs/${CODE.replaceAll('Q', 'é')}`,
	`/clubs/${'-'.repeat(64)}${CODE}`,
	`${CLUB}?x=${'a'.repeat(2100)}`,
	'/matches',
	'/',
	''
];

describe('which club addresses need a signed-in player', () => {
	it.each([
		CLUB,
		`${CLUB}/`,
		'/clubs/hello',
		// The backend decides what a code is, so any one part is the club page's to answer.
		'/clubs/invites',
		'/clubs/invites/',
		'/clubs/made%20up',
		'/clubs/new%2F',
		'/clubs/%256Eew'
	])('%s does not: the page itself welcomes a visitor', (path) => {
		expect(isGuardedPath(path)).toBe(false);
		expect(redirectFor(at(path), false)).toBeNull();
	});

	it.each([
		'/clubs',
		'/clubs/',
		'/clubs/new',
		'/clubs/new/',
		// SvelteKit decodes an address before it picks the page, so this one is `/clubs/new` too.
		'/clubs/%6Eew',
		'/clubs/n%65w/',
		`${CLUB}/manage`,
		`${CLUB}/manage/`,
		`${CLUB}/admins`,
		`${CLUB}/organizers`,
		`${CLUB}/%6Danage`,
		`${CLUB}//`,
		'/clubs/%zz',
		'/clubs/invites/made-up-key',
		'/clubs/invites/made-up-key/'
	])('%s does', (path) => {
		expect(isGuardedPath(path)).toBe(true);
		expect(redirectFor(at(path), false)).toBe(`/account/login${query(path)}`);
	});

	it('the page has the nav, for a signed-in player', () => {
		expect(isBarePath(CLUB)).toBe(false);
		expect(redirectFor(at(CLUB), true)).toBeNull();
	});
});

it('sharedPage says which kind of page `next` leads to', () => {
	expect(sharedPage(CLUB)).toBe('club');
	expect(sharedPage(`/players/${buildCode('player', 'QQQ7777')}`)).toBe('player');
	for (const next of ['/clubs/new', `${CLUB}/manage`, INVITE, `//evil.example${CLUB}`, '', null]) {
		expect(sharedPage(next), String(next)).toBeNull();
	}
});

describe('clubNext', () => {
	it.each([
		CLUB,
		`/clubs/${CODE.toLowerCase()}`,
		`/clubs/${CODE.replaceAll('-', '')}`,
		`/clubs/${CODE.slice(2)}`,
		`${CLUB}?format=singles`,
		`${CLUB}#rankings`,
		`${CLUB}/`,
		`${CLUB}/?format=singles`,
		`${CLUB}?next=//evil.example`,
		`${CLUB}?next=${encodeURIComponent('/account/login?next=https://evil.example')}`,
		`/x/../clubs/${CODE}`
	])('builds the address again from the code: %j', (next) => {
		expect(clubNext(next)).toBe(CLUB);
	});

	it.each(REFUSED)('refuses %j', (next) => {
		expect(clubNext(next)).toBeNull();
		expect(keepNext('/account/signup', search(next))).toBe('/account/signup');
	});

	it('refuses a missing value', () => {
		expect(clubNext(null)).toBeNull();
		expect(clubNext(undefined)).toBeNull();
	});
});

describe('keepNext', () => {
	it.each(['/account/login', '/account/signup'])('carries only the built address to %s', (path) => {
		const typed = `/clubs/${CODE.toLowerCase()}?next=//evil.example#x`;
		expect(keepNext(path, search(typed))).toBe(path + query(CLUB));
	});

	it('leaves a club out when asked, and nothing else', () => {
		const keep = (next: string) => keepNext('/account/signup', search(next), { shared: false });
		expect(keep(CLUB)).toBe('/account/signup');
		expect(keep(INVITE)).toBe(`/account/signup${query(INVITE)}`);
		expect(keep(AUTHORIZE)).toBe(`/account/signup${query(AUTHORIZE)}`);
	});

	it.each([INVITE, AUTHORIZE])('carries %s as keepAuthorizeNext does', (next) => {
		expect(keepNext('/account/signup', search(next))).toBe(
			keepAuthorizeNext('/account/signup', search(next))
		);
	});
});

describe('a sign out carries no club', () => {
	const PLACES = [
		at(CLUB),
		at('/account/login', CLUB),
		at('/account/signup', CLUB),
		at('/account/sign-out', CLUB)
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
		expect(redirectFor(at('/account/sign-out', CLUB), false)).toBe('/account/login');
	});
});

it.each(['/account/login', '/account/signup'])(
	'a signed-in player on %s goes home, not to a club someone else was on the way to',
	(path) => {
		expect(redirectFor(at(path, CLUB), true)).toBe('/');
	}
);

it('is no secret, so its address stays in the history', () => {
	expect(holdsLinkAddress(at(CLUB))).toBe(false);
	expect(holdsLinkAddress(at('/account/login', CLUB))).toBe(false);
});
