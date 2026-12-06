/**
 * Review round 3, finding 1 (issue #448). The agreements notice is up and the check view shows.
 * The player taps "These are my details", then Accept in the notice. The accept answers first and
 * the layout loads again, which waits for the send. The send then gets the 403
 * `agreements_required` decided before the accept. The load kept that outcome and never read, so
 * the page asked for an accept with no notice left. A load must read again after a send that
 * ended in a state a load can lift: agreements, two-factor, or a problem reaching the server.
 * Made-up details.
 */
import { describe, expect, it } from 'vitest';
import { AGREEMENTS_REQUIRED, AppError, MFA_REQUIRED } from '#lib/api/index.js';
import { createMyCode } from './my-code.svelte.js';
import type { CreateMyPlayerResult } from './services.js';
import type { SignupDetails } from './types.js';

const SHOWN: SignupDetails = {
	firstName: 'Odile',
	lastName: 'Varnum',
	birthYear: 1988,
	birthMonth: 3,
	genderDivision: 'womens',
	city: '',
	region: ''
};

function slow() {
	let fail: (error: unknown) => void = () => undefined;
	let asked: () => void = () => undefined;
	const created = new Promise<void>((resolve) => (asked = resolve));
	let playerReads = 0;
	const mine = createMyCode({
		fetchMyPlayer: async () => {
			playerReads += 1;
			return 'none';
		},
		fetchMySignupDetails: async () => SHOWN,
		createMyPlayer: () =>
			new Promise<CreateMyPlayerResult>((_, reject) => {
				fail = reject;
				asked();
			})
	});
	return { mine, created, fail: (error: unknown) => fail(error), reads: () => playerReads };
}

const error = (kind: 'forbidden' | 'network' | 'server', status: number | null, code: string) =>
	new AppError({ kind, status, code, message: 'x', fields: {} });

describe('a load during a confirm that ends in a state a load can lift', () => {
	it.each([
		['agreements_required', error('forbidden', 403, AGREEMENTS_REQUIRED)],
		['mfa_required', error('forbidden', 403, MFA_REQUIRED)],
		['no connection', error('network', null, 'network')],
		['a 500', error('server', 500, 'server_error')]
	])('reads again after %s', async (_, failure) => {
		const { mine, created, fail, reads } = slow();
		await mine.load();
		const confirming = mine.confirmDetails();
		await created;
		const loading = mine.load();
		fail(failure);
		await Promise.all([confirming, loading]);
		expect(reads()).toBe(2);
		expect(mine.status).toBe('confirm-details');
		expect(mine.signupDetails).toEqual(SHOWN);
		expect(mine.detailProblem).toBeNull();
	});
});
