/**
 * Review round 2, finding 5 (issue #448). A load started while a confirm or submit was in flight
 * dropped that send's result: the confirm's age refusal, a missing detail or a problem line was
 * lost, and the load showed the check view again with no message. A load must wait for the whole
 * send and keep its outcome. Made-up details.
 */
import { describe, expect, it } from 'vitest';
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

/** A backend whose create answers only when `answer` is called. */
function slow() {
	let answer: (result: CreateMyPlayerResult) => void = () => undefined;
	let asked: () => void = () => undefined;
	const created = new Promise<void>((resolve) => (asked = resolve));
	const mine = createMyCode({
		fetchMyPlayer: async () => 'none',
		fetchMySignupDetails: async () => SHOWN,
		createMyPlayer: () =>
			new Promise<CreateMyPlayerResult>((resolve) => {
				answer = resolve;
				asked();
			})
	});
	return { mine, created, answer: (result: CreateMyPlayerResult) => answer(result) };
}

describe('a load during a confirm', () => {
	it('keeps the age refusal', async () => {
		const { mine, created, answer } = slow();
		await mine.load();
		const confirming = mine.confirmDetails();
		await created;
		const loading = mine.load();
		answer({ kind: 'refused' });
		await Promise.all([confirming, loading]);
		expect(mine.status).toBe('refused');
	});

	it('keeps the empty form for a missing detail', async () => {
		const { mine, created, answer } = slow();
		await mine.load();
		const confirming = mine.confirmDetails();
		await created;
		const loading = mine.load();
		answer({ kind: 'needs-details', fields: { birth_year: 'Enter your birth year.' } });
		await Promise.all([confirming, loading]);
		expect(mine.status).toBe('needs-details');
		expect(mine.signupDetails).toBeNull();
	});

	it('keeps the problem line of an invalid answer', async () => {
		const { mine, created, answer } = slow();
		await mine.load();
		const confirming = mine.confirmDetails();
		await created;
		const loading = mine.load();
		answer({ kind: 'invalid', fields: { city: 'Choose a city from the list.' } });
		await Promise.all([confirming, loading]);
		expect(mine.status).toBe('confirm-details');
		expect(mine.detailProblem).toBe('Choose a city from the list.');
	});
});
