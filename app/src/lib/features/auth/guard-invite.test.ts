/**
 * An organizer's invite (frontend#517): `/organizer/invites/{key}`. The key is a secret, so its
 * address is kept out of the history as a link request is. Made-up keys only.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { goto } from '$app/navigation';
import {
	holdsLinkAddress,
	inviteNext,
	isBarePath,
	isGuardedPath,
	keepAuthorizeNext,
	leadsToLink,
	redirectFor
} from './guard';
import { goAfterSignIn } from './navigation';

vi.mock('$app/navigation', () => ({ goto: vi.fn() }));
vi.mock('$app/paths', () => ({ resolve: (path: string) => path }));
const mockedGoto = vi.mocked(goto);

const INVITE = `/organizer/invites/${'made-up_key'.padEnd(43, '0')}`;
const at = (pathname: string, next: string) => ({
	pathname,
	search: `?${new URLSearchParams({ next })}`
});
const ACCOUNT_PAGES = ['/account/login', '/account/signup', '/account/password/reset'];

/** Addresses that are no invite, or try to leave the site. */
const OTHERS = [
	'/organizer',
	'/organizer/invites',
	'/organizer/invites/',
	'/organizer/invitesx/abc',
	'/organizer/members/G-TEST-0001',
	'/matches',
	'https://evil.example/organizer/invites/abc',
	'//evil.example/organizer/invites/abc',
	'/organizer/invites/../members/G-TEST-0001',
	'/organizer/invites/%2e%2e/members/G-TEST-0001'
];

beforeEach(() => {
	mockedGoto.mockReset();
	mockedGoto.mockResolvedValue(undefined);
});

describe('an invite', () => {
	it('needs a signed-in player, on a page with no nav', () => {
		expect(isGuardedPath(INVITE)).toBe(true);
		expect(isBarePath(INVITE)).toBe(true);
		for (const path of ['/organizer', '/organizer/invites', '/organizer/members/G-TEST-0001']) {
			expect(isBarePath(path), path).toBe(false);
		}
	});

	it('sends a signed-out player to sign in and back', () => {
		expect(redirectFor({ pathname: INVITE, search: '' }, false)).toBe(
			`/account/login?next=${encodeURIComponent(INVITE)}`
		);
	});

	it('is known in next, and nothing else is', () => {
		expect(inviteNext(INVITE)).toBe(INVITE);
		expect(leadsToLink(INVITE)).toBe(true);
		for (const next of [...OTHERS, '', null, undefined]) {
			expect(inviteNext(next), String(next)).toBeNull();
			expect(leadsToLink(next), String(next)).toBe(false);
		}
	});

	it('does not stay in the history, on its page or in next', () => {
		expect(holdsLinkAddress({ pathname: INVITE, search: '' })).toBe(true);
		for (const path of ACCOUNT_PAGES) {
			expect(holdsLinkAddress(at(path, INVITE)), path).toBe(true);
		}
		for (const pathname of ['/organizer', '/organizer/invites', '/organizer/members/G-TEST-0001']) {
			expect(holdsLinkAddress({ pathname, search: '' }), pathname).toBe(false);
		}
	});

	it('goes along from one account page to another, and no other page does', () => {
		const keep = (next: string) =>
			keepAuthorizeNext('/account/signup', new URLSearchParams({ next }));
		expect(keep(INVITE)).toBe(`/account/signup?next=${encodeURIComponent(INVITE)}`);
		for (const next of OTHERS) expect(keep(next), next).toBe('/account/signup');
	});

	it('takes a signed-in player from an account page to it', () => {
		for (const path of ACCOUNT_PAGES) {
			expect(redirectFor(at(path, INVITE), true), path).toBe(INVITE);
		}
		for (const next of OTHERS) {
			expect(redirectFor(at('/account/login', next), true), next).toBe('/');
		}
	});

	it('opens after a sign in in place of the sign-in page', async () => {
		await goAfterSignIn(new URLSearchParams({ next: INVITE }));
		expect(mockedGoto.mock.calls).toEqual([[INVITE, { replaceState: true }]]);
	});
});
