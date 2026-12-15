import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { session, type OrganizerMembership } from '#lib/features/auth/index.js';
import { membershipFor } from './services.js';

const CODE = 'G-QH5D-9VLM';
const ADMIN: OrganizerMembership = {
	organizer: CODE,
	name: 'Saltmarsh Open Play',
	role: 'admin',
	verified: true,
	verification_requested: false,
	in_trial: false,
	trial: null
};

beforeEach(() => {
	session.apply({ status: 'signed_in', email: 'admin@example.com' });
	session.organizers = [ADMIN];
});
afterEach(() => session.reset());

describe('membershipFor', () => {
	it('finds the membership from a lower-case or hyphen-free code', () => {
		expect(membershipFor('g-qh5d-9vlm')).toBe(ADMIN);
		expect(membershipFor('GQH5D9VLM')).toBe(ADMIN);
	});

	it('is null for an organizer the account is not in, and while unknown', () => {
		expect(membershipFor('G-ZZZZ-0001')).toBeNull();
		session.organizers = null;
		expect(membershipFor('G-ZZZZ-0001')).toBeNull();
	});

	it('keeps the last known membership after a failed read, and drops it after a good one', () => {
		expect(membershipFor(CODE)).toBe(ADMIN);
		session.organizers = [];
		session.organizersFailed = true;
		expect(membershipFor(CODE)).toBe(ADMIN);
		session.organizersFailed = false;
		expect(membershipFor(CODE)).toBeNull();
	});

	it('does not hand one account the last known membership of another', () => {
		expect(membershipFor(CODE)).toBe(ADMIN);
		session.apply({ status: 'signed_in', email: 'other@example.com' });
		session.organizers = [];
		session.organizersFailed = true;
		expect(membershipFor(CODE)).toBeNull();
	});

	it('forgets the last known membership when the account signs out', () => {
		expect(membershipFor(CODE)).toBe(ADMIN);
		session.apply({ status: 'signed_out' });
		session.apply({ status: 'signed_in', email: 'admin@example.com' });
		session.organizers = [];
		session.organizersFailed = true;
		expect(membershipFor(CODE)).toBeNull();
	});
});
