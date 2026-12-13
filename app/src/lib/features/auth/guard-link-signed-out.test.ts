/** "Not you? Sign out" on the consent page (frontend#520) ends on that page without its request. */
import { describe, expect, it } from 'vitest';
import { redirectFor } from './guard';

describe('the consent page for a signed-out player', () => {
	it('stays open with no request in the address: there is nothing to come back to', () => {
		expect(redirectFor({ pathname: '/link/consent', search: '' }, false)).toBeNull();
	});

	it('still needs a sign in with a request, so an expired session comes back to it', () => {
		for (const search of ['?request=abc', '?request=', '?x=1&request=abc']) {
			const to = redirectFor({ pathname: '/link/consent', search }, false);
			expect(to, search).toBe(
				`/account/login?next=${encodeURIComponent(`/link/consent${search}`)}`
			);
		}
	});

	it('is the only link page that does', () => {
		expect(redirectFor({ pathname: '/link/continue', search: '' }, false)).toBe(
			'/account/login?next=%2Flink%2Fcontinue'
		);
	});
});
