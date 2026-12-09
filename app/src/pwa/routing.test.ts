import { describe, expect, it } from 'vitest';
import { cacheName, isNetworkOnly, route, staleCaches } from './routing';

const origin = 'https://app.example';
const precached = new Set(['/index.html', '/_app/immutable/app.js', '/manifest.webmanifest']);
const decide = (path: string, init: { method?: string; mode?: string; origin?: string } = {}) =>
	route({
		method: init.method ?? 'GET',
		mode: init.mode ?? 'no-cors',
		url: new URL(path, init.origin ?? origin),
		origin,
		precached
	});

describe('isNetworkOnly', () => {
	it('covers the API and the auth paths', () => {
		expect(isNetworkOnly('/api/v1/matches')).toBe(true);
		expect(isNetworkOnly('/_allauth/browser/v1/auth/session')).toBe(true);
		expect(isNetworkOnly('/api')).toBe(true);
	});

	it('covers the Django partner token endpoint, which shares the host', () => {
		expect(isNetworkOnly('/oauth/token/')).toBe(true);
		expect(isNetworkOnly('/oauth')).toBe(true);
		expect(isNetworkOnly('/oauthx')).toBe(false);
	});

	it('leaves app paths alone', () => {
		expect(isNetworkOnly('/matches')).toBe(false);
		expect(isNetworkOnly('/apiary')).toBe(false);
	});
});

describe('two-factor calls (frontend#261)', () => {
	// Every path the two-factor and reauthentication screens call. None may ever be cached.
	const paths = [
		'/_allauth/browser/v1/auth/2fa/authenticate',
		'/_allauth/browser/v1/auth/2fa/reauthenticate',
		'/_allauth/browser/v1/auth/reauthenticate',
		'/_allauth/browser/v1/auth/session',
		'/_allauth/browser/v1/account/authenticators',
		'/_allauth/browser/v1/account/authenticators/totp',
		'/_allauth/browser/v1/account/authenticators/recovery-codes',
		'/_allauth/browser/v1/account/authenticators/webauthn',
		'/_allauth/browser/v1/account/authenticators/webauthn?passwordless=true',
		'/_allauth/browser/v1/auth/webauthn/login',
		'/_allauth/browser/v1/auth/webauthn/authenticate',
		'/_allauth/browser/v1/auth/webauthn/reauthenticate',
		'/api/v1/organizer/organizers',
		'/api/v1/organizer/events'
	];

	it.each(paths)('never caches %s', (path) => {
		expect(isNetworkOnly(path)).toBe(true);
		for (const method of ['GET', 'POST', 'DELETE']) {
			expect(decide(path, { method })).toBe('ignore');
			expect(decide(path, { method, mode: 'navigate' })).toBe('ignore');
		}
	});
});

describe('route', () => {
	it('answers precached files from the cache', () => {
		expect(decide('/_app/immutable/app.js')).toBe('precached');
		expect(decide('/manifest.webmanifest')).toBe('precached');
	});

	it('serves page loads with the shell fallback, whatever the path', () => {
		expect(decide('/', { mode: 'navigate' })).toBe('navigation');
		expect(decide('/matches/ABC', { mode: 'navigate' })).toBe('navigation');
	});

	it('never touches the API or the auth paths, even for a page load', () => {
		expect(decide('/api/v1/me')).toBe('ignore');
		expect(decide('/_allauth/browser/v1/auth/login')).toBe('ignore');
		expect(decide('/api/v1/me', { mode: 'navigate' })).toBe('ignore');
		expect(decide('/oauth/token/', { mode: 'navigate' })).toBe('ignore');
	});

	it('ignores writes, other origins and files it did not precache', () => {
		expect(decide('/matches', { method: 'POST', mode: 'navigate' })).toBe('ignore');
		expect(decide('/_app/immutable/app.js', { origin: 'https://cdn.example' })).toBe('ignore');
		expect(decide('/unknown.png')).toBe('ignore');
	});

	it('never caches the city search, which is another origin', () => {
		// The literal Photon address with a query, as a request from the app would send it.
		const search = 'https://photon.komoot.io/api/?q=Riverbend&limit=15';
		expect(decide(search, { mode: 'cors' })).toBe('ignore');
		expect(decide(search, { mode: 'navigate' })).toBe('ignore');
	});
});

describe('staleCaches', () => {
	it('keeps the current build and deletes older shell caches only', () => {
		const names = [cacheName('1'), cacheName('2'), 'other-cache'];
		expect(staleCaches(names, '2')).toEqual([cacheName('1')]);
	});
});

describe('profile pictures (frontend#273)', () => {
	// A picture, its upload and removal, and its reports. A cached picture could show after the
	// player removed it or hid it, so none may ever be cached.
	const paths = [
		'/api/v1/players/ABC123/picture/3/128',
		'/api/v1/players/ABC123/picture/3/512',
		'/api/v1/me/player/picture',
		'/api/v1/players/ABC123/picture/reports'
	];

	it.each(paths)('never caches %s', (path) => {
		expect(isNetworkOnly(path)).toBe(true);
		for (const method of ['GET', 'POST', 'DELETE']) {
			expect(decide(path, { method })).toBe('ignore');
			expect(decide(path, { method, mode: 'navigate' })).toBe('ignore');
		}
	});
});
