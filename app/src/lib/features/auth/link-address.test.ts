/** Addresses that hold a link request (frontend#520) must not stay in the history. */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { goto } from '$app/navigation';
import { holdsLinkAddress } from './guard';
import { goAfterSignIn } from './navigation';

vi.mock('$app/navigation', () => ({ goto: vi.fn() }));
vi.mock('$app/paths', () => ({ resolve: (path: string) => path }));
const mockedGoto = vi.mocked(goto);

const CONSENT = '/link/consent?request=abc';
const AUTHORIZE = '/oauth/authorize/?client_id=made-up&state=abc%2B%3D';
const CONTINUE = `/link/continue?${new URLSearchParams({ next: AUTHORIZE })}`;
const at = (pathname: string, next: string) => ({
	pathname,
	search: `?${new URLSearchParams({ next })}`
});

beforeEach(() => {
	mockedGoto.mockReset();
	mockedGoto.mockResolvedValue(undefined);
});

describe('holdsLinkAddress', () => {
	it.each([CONSENT, AUTHORIZE, CONTINUE])('is true with next at %s', (next) => {
		for (const path of ['/account/login', '/account/signup', '/account/password/reset']) {
			expect(holdsLinkAddress(at(path, next)), path).toBe(true);
		}
	});

	it('is true on the link pages themselves', () => {
		expect(holdsLinkAddress({ pathname: '/link/consent', search: '?request=abc' })).toBe(true);
		expect(holdsLinkAddress(at('/link/continue', AUTHORIZE))).toBe(true);
	});

	it.each([
		{ pathname: '/link/consent', search: '' },
		{ pathname: '/account/login', search: '' },
		{ pathname: '/matches', search: '?request=abc' },
		at('/account/login', '/matches'),
		at('/account/login', '/link/consentx?request=abc'),
		at('/account/login', 'https://evil.example/link/consent?request=abc'),
		// They hold a key too, but their history entries are kept (frontend#651).
		{ pathname: '/account/verify-email/made-up-key', search: '' },
		{ pathname: '/account/password/reset/key/made-up-key', search: '' },
		{ pathname: '/account/export/made-up-key', search: '' },
		at('/account/login', '/account/export/made-up-key')
	])('is false for %j', (url) => {
		expect(holdsLinkAddress(url)).toBe(false);
	});
});

describe('goAfterSignIn', () => {
	it.each([CONSENT, CONTINUE])('opens %s in place of the sign-in page', async (next) => {
		await goAfterSignIn(new URLSearchParams({ next }));
		expect(mockedGoto.mock.calls).toEqual([[next, { replaceState: true }]]);
	});

	it('goes home in place of it too, when that page cannot be opened', async () => {
		mockedGoto.mockRejectedValueOnce(new Error('made-up'));
		await goAfterSignIn(new URLSearchParams({ next: CONSENT }));
		expect(mockedGoto.mock.calls.at(-1)).toEqual(['/', { replaceState: true }]);
	});
});
