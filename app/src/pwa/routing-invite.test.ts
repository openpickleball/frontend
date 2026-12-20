/** An organizer's or a club's invite (frontend#517, frontend#518): the worker never caches its address or its accept. */
import { describe, expect, it } from 'vitest';
import { route } from './routing';

const origin = 'https://app.example';
const precached = new Set(['/index.html', '/_app/immutable/app.js']);
const decide = (path: string, mode: string) =>
	route({ method: 'GET', mode, url: new URL(path, origin), origin, precached });

describe('an invite address', () => {
	it('opens as any page, network first, and never as a cached file', () => {
		for (const path of [
			'/organizer/invites/made-up-key',
			`/account/login?next=${encodeURIComponent('/organizer/invites/made-up-key')}`,
			'/clubs/invites/made-up-key',
			`/account/login?next=${encodeURIComponent('/clubs/invites/made-up-key')}`
		]) {
			expect(decide(path, 'navigate'), path).toBe('navigation');
			expect(decide(path, 'cors'), path).toBe('ignore');
		}
	});

	it('leaves the accept to the browser', () => {
		for (const path of ['/api/v1/organizer/invites/accept', '/api/v1/clubs/invites/accept']) {
			const url = new URL(path, origin);
			expect(route({ method: 'POST', mode: 'cors', url, origin, precached }), path).toBe('ignore');
		}
	});
});
