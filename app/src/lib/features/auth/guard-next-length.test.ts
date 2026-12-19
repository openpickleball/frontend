/**
 * Parsing an address can make it longer: each accented letter becomes six characters. `safeNext` must
 * answer the same for its own answer, or the guard sends the sign-out page to itself without end
 * (frontend#652). Made-up keys only.
 */
import { describe, expect, it } from 'vitest';
import { authorizeNext, redirectFor, safeNext, signOutNext } from './guard';

const INVITE = `/organizer/invites/${'é'.repeat(400)}`;
const AUTHORIZE = `/oauth/authorize/?state=${'é'.repeat(1500)}`;
const SIGN_OUT = '/account/sign-out';

describe('safeNext', () => {
	it.each([
		['an invite', INVITE],
		['the authorize address', AUTHORIZE],
		['any page', `/matches?x=${'é'.repeat(400)}`]
	])('refuses %s that is too long once it is parsed', (_, next) => {
		expect(next.length).toBeLessThan(2048);
		expect(safeNext(next)).toBeNull();
	});

	it.each([
		`/organizer/invites/${'é'.repeat(300)}`,
		`/oauth/authorize/?state=${'é'.repeat(1300)}`,
		`/matches?x=${'a'.repeat(2037)}`
	])('keeps one that is short enough, the same way each time', (next) => {
		const kept = safeNext(next);
		expect(kept).not.toBeNull();
		expect(safeNext(kept)).toBe(kept);
	});

	it('still takes a long authorize address', () => {
		const next = `/oauth/authorize/?state=${'a'.repeat(6000)}`;
		expect(authorizeNext(next)).toBe(next);
	});
});

it.each([INVITE, AUTHORIZE])('the guard settles on the sign-out page with a long next', (long) => {
	let address: string | null = `${SIGN_OUT}?next=${encodeURIComponent(long)}`;
	let kept: string | null = null;
	let hops = 0;
	// As `enforceGuard` does it, until a page may show.
	while (address !== null && hops < 10) {
		const url = new URL(address, 'http://localhost');
		kept = signOutNext(url) ?? kept;
		address = redirectFor(url, false, { unconfirmed: true, read: true, next: kept });
		if (address !== null) hops += 1;
	}
	expect(hops).toBeLessThan(2);
});
