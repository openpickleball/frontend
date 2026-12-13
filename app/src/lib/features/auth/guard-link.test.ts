/**
 * Log in with OPEN (frontend#520): the backend sends a player to sign in with `next` at its own
 * authorize address, `/oauth/authorize/?...`. Made-up client values only.
 */
import { describe, expect, it } from 'vitest';
import {
	authorizeNext,
	isBarePath,
	isGuardedPath,
	keepAuthorizeNext,
	redirectFor,
	safeNext
} from './guard';

const AUTHORIZE =
	'/oauth/authorize/?response_type=code&client_id=made-up&state=abc%2B%2F%3D&scope=profile%3Aread';
const search = (next: string) => new URLSearchParams({ next });

/** Values that try to leave the site, or only look like the authorize path. */
const CRAFTED = [
	'https://evil.example/oauth/authorize/',
	'//evil.example/oauth/authorize/',
	'/\\evil.example/oauth/authorize/',
	'/..//evil.example/oauth/authorize/',
	'/\t/evil.example/oauth/authorize/',
	'javascript:alert(1)//oauth/authorize/',
	'/oauth/authorize',
	'/oauth/authorize?client_id=x',
	'/oauth/authorize/x',
	'/oauth/authorize/../token/',
	'/oauth/authorize/%2e%2e/%2e%2e/api/v1/me',
	'/oauth/authorizex/',
	'/OAUTH/AUTHORIZE/',
	'/oauth/token/',
	'/oauth/authorize%2F',
	'/x/oauth/authorize/',
	'/record?next=/oauth/authorize/',
	'/record#/oauth/authorize/'
];

describe('authorizeNext', () => {
	it('gives the authorize address with its query as it came', () => {
		expect(authorizeNext(AUTHORIZE)).toBe(AUTHORIZE);
		expect(authorizeNext('/oauth/authorize/')).toBe('/oauth/authorize/');
	});

	it.each(CRAFTED)('refuses %j', (next) => {
		expect(authorizeNext(next)).toBeNull();
	});

	it('refuses an empty or missing value', () => {
		expect(authorizeNext('')).toBeNull();
		expect(authorizeNext(null)).toBeNull();
		expect(authorizeNext(undefined)).toBeNull();
	});

	it('takes the longest state the backend allows, 500 characters of 4 bytes each', () => {
		const long = `/oauth/authorize/?client_id=made-up&state=${'%F0%9F%8E%BE'.repeat(500)}`;
		expect(long.length).toBeGreaterThan(6000);
		expect(authorizeNext(long)).toBe(long);
	});

	it('refuses an address longer than the backend can answer', () => {
		expect(authorizeNext(`/oauth/authorize/?state=${'a'.repeat(8190)}`)).toBeNull();
	});

	it('keeps the old length limit for every other next', () => {
		expect(safeNext(`/matches?x=${'a'.repeat(2100)}`)).toBeNull();
		expect(safeNext(`/oauth/authorizex/?x=${'a'.repeat(2100)}`)).toBeNull();
	});
});

describe('the link pages', () => {
	it('need a signed-in player', () => {
		expect(isGuardedPath('/link/consent')).toBe(true);
		expect(isGuardedPath('/link/continue')).toBe(true);
		expect(isGuardedPath('/link')).toBe(false);
		expect(isGuardedPath('/link/consentx')).toBe(false);
	});

	it('are bare, like the account pages', () => {
		for (const path of ['/link/consent', '/link/continue', '/account/login']) {
			expect(isBarePath(path), path).toBe(true);
		}
		for (const path of ['/', '/linked', '/link/consentx', '/account/sessions', '/settings']) {
			expect(isBarePath(path), path).toBe(false);
		}
	});

	it('send a signed-out player to sign in and back, with the request kept', () => {
		expect(redirectFor({ pathname: '/link/consent', search: '?request=abc' }, false)).toBe(
			'/account/login?next=%2Flink%2Fconsent%3Frequest%3Dabc'
		);
		expect(safeNext('/link/consent?request=abc')).toBe('/link/consent?request=abc');
	});
});

describe('redirectFor with next at the authorize address', () => {
	const at = (pathname: string, next: string) => ({ pathname, search: `?${search(next)}` });

	it.each(['/account/login', '/account/signup', '/account/password/reset'])(
		'sends a signed-in player on %s to the continue page, with the address',
		(pathname) => {
			const to = new URL(redirectFor(at(pathname, AUTHORIZE), true) ?? '', 'http://app.invalid');
			expect(to.pathname).toBe('/link/continue');
			expect([...to.searchParams]).toEqual([['next', AUTHORIZE]]);
		}
	);

	it.each([...CRAFTED, '/matches'])('sends a signed-in player home for next %j', (next) => {
		expect(redirectFor(at('/account/login', next), true)).toBe('/');
	});

	it('leaves a signed-out player on the sign-in page', () => {
		expect(redirectFor(at('/account/login', AUTHORIZE), false)).toBeNull();
	});
});

describe('keepAuthorizeNext', () => {
	it('carries the authorize address to the other account page', () => {
		const to = new URL(keepAuthorizeNext('/account/signup', search(AUTHORIZE)), 'http://a.invalid');
		expect(to.pathname).toBe('/account/signup');
		expect([...to.searchParams]).toEqual([['next', AUTHORIZE]]);
	});

	it('leaves the link as it was for any other next, and for none', () => {
		for (const next of [...CRAFTED, '/matches']) {
			expect(keepAuthorizeNext('/account/signup', search(next)), next).toBe('/account/signup');
		}
		expect(keepAuthorizeNext('/account/signup', new URLSearchParams())).toBe('/account/signup');
	});
});
