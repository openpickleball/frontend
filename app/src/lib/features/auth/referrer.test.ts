/**
 * A page sets its own referrer policy only once it renders, after the first session calls. An
 * address with a secret (frontend#517, frontend#520, frontend#651) needs it before them. Made-up keys only.
 */
import { describe, expect, it } from 'vitest';
import { hideAddress } from './referrer';

type Meta = { name: string; content: string };

function opened(address: string) {
	const added: Meta[] = [];
	const document = {
		createElement: () => ({ name: '', content: '' }),
		head: { append: (meta: Meta) => added.push(meta) }
	};
	hideAddress(new URL(address, 'http://localhost'), document as unknown as Document);
	return added;
}

const INVITE = '/organizer/invites/made-up-key';
const CLUB_INVITE = '/clubs/invites/made-up-key';
const EXPORT = '/account/export/made-up-key';

describe('hideAddress', () => {
	it.each([
		INVITE,
		`/account/login?next=${encodeURIComponent(INVITE)}`,
		`/account/signup?next=${encodeURIComponent(INVITE)}`,
		CLUB_INVITE,
		`/account/login?next=${encodeURIComponent(CLUB_INVITE)}`,
		`/account/signup?next=${encodeURIComponent(CLUB_INVITE)}`,
		'/link/consent?request=made-up',
		'/account/verify-email/made-up-key',
		'/account/verify-email/OA%3A1made-up%3Aup',
		'/account/password/reset/key/made-up-key',
		EXPORT,
		`/account/login?next=${encodeURIComponent(EXPORT)}`
	])('stops every Referer for the app opened at %s', (address) => {
		expect(opened(address)).toEqual([{ name: 'referrer', content: 'no-referrer' }]);
	});

	it.each([
		'/',
		'/organizer',
		'/clubs/C-TEST-0001',
		'/account/login?next=%2Fmatches',
		'/account/login?next=%2Faccount%2Fexport',
		'/account/export',
		'/account/export/',
		'/account/verify-email',
		'/account/password/reset',
		'/account/password/reset/key',
		'/account/sessions'
	])('leaves %s alone', (address) => {
		expect(opened(address)).toEqual([]);
	});
});
