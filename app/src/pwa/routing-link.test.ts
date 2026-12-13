/** Log in with OPEN (frontend#520): neither the handle nor the authorize address is ever cached. */
import { describe, expect, it } from 'vitest';
import { isNetworkOnly, route } from './routing';

const origin = 'https://app.example';
const precached = new Set(['/index.html', '/_app/immutable/app.js']);
const decide = (path: string, mode: string) =>
	route({ method: 'GET', mode, url: new URL(path, origin), origin, precached });

describe('the Log in with OPEN addresses', () => {
	it('leaves the authorize address and the request calls to the browser', () => {
		expect(isNetworkOnly('/oauth/authorize/')).toBe(true);
		for (const path of [
			'/oauth/authorize/?client_id=made-up&state=abc',
			'/api/v1/me/link-requests/made-up',
			'/api/v1/me/link-requests/made-up/approve'
		]) {
			expect(decide(path, 'navigate'), path).toBe('ignore');
			expect(decide(path, 'cors'), path).toBe('ignore');
		}
	});

	it('opens the link pages as any page, network first, and never as a cached file', () => {
		for (const path of ['/link/consent?request=made-up', '/link/continue?next=made-up']) {
			expect(decide(path, 'navigate'), path).toBe('navigation');
			expect(decide(path, 'cors'), path).toBe('ignore');
		}
	});
});
