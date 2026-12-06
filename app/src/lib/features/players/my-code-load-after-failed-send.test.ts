/**
 * Review round 4 (issue #448). A load during a confirm reads again after a failed send. These are
 * the signed-out (401) and unverified (403 with no code) cases, besides the ones in
 * `my-code-load-lifts-send.test.ts`. The read gets the same answer, so the status stays.
 * Made-up details.
 */
import { describe, expect, it } from 'vitest';
import { AppError } from '#lib/api/index.js';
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

function slow(failure: AppError) {
	let fail: (error: unknown) => void = () => undefined;
	let asked: () => void = () => undefined;
	const created = new Promise<void>((resolve) => (asked = resolve));
	let playerReads = 0;
	const mine = createMyCode({
		fetchMyPlayer: async () => {
			playerReads += 1;
			// The first read is the load before the confirm. Later ones get the send's answer.
			if (playerReads > 1) throw failure;
			return 'none';
		},
		fetchMySignupDetails: async () => SHOWN,
		createMyPlayer: () =>
			new Promise<CreateMyPlayerResult>((_, reject) => {
				fail = reject;
				asked();
			})
	});
	return { mine, created, fail: () => fail(failure), reads: () => playerReads };
}

describe('a load during a confirm that fails', () => {
	it.each([
		[
			'signed out (401)',
			new AppError({
				kind: 'unauthenticated',
				status: 401,
				code: 'unauthenticated',
				message: 'x',
				fields: {}
			}),
			'signed-out'
		],
		[
			'unverified (403 with no code)',
			new AppError({ kind: 'forbidden', status: 403, code: 'forbidden', message: 'x', fields: {} }),
			'unverified'
		]
	] as const)('reads again when %s, and shows what the read says', async (_, failure, status) => {
		const { mine, created, fail, reads } = slow(failure);
		await mine.load();
		const confirming = mine.confirmDetails();
		await created;
		const loading = mine.load();
		fail();
		await Promise.all([confirming, loading]);
		expect(reads()).toBe(2);
		expect(mine.status).toBe(status);
		expect(mine.signupDetails).toBeNull();
		expect(mine.sending).toBe(false);
	});
});
