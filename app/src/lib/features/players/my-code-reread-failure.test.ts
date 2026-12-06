/**
 * Review round 2, finding 4 (issue #448). A failed re-read before a confirm went to the error
 * screen and dropped the details. Offline or a 5xx must keep the details on screen with a
 * problem line, as a failed confirm does, and send nothing. Made-up details.
 */
import { describe, expect, it } from 'vitest';
import { AppError, type AppErrorKind } from '#lib/api/index.js';
import { createMyCode } from './my-code.svelte.js';
import type { PlayerCreateIn } from './services.js';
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

function make(failure: AppError) {
	const posts: PlayerCreateIn[] = [];
	let reads = 0;
	const mine = createMyCode({
		fetchMyPlayer: async () => 'none',
		fetchMySignupDetails: async () => {
			reads += 1;
			if (reads > 1) throw failure;
			return SHOWN;
		},
		createMyPlayer: async (body) => {
			posts.push(body);
			throw new Error('no create expected');
		}
	});
	return { mine, posts };
}

const failure = (kind: AppErrorKind, status: number | null, message: string) =>
	new AppError({ kind, status, code: kind, message, fields: {} });

describe('a confirm whose re-read fails', () => {
	it.each([
		['offline', failure('network', null, "We can't reach the server.")],
		['a 500', failure('server', 500, 'Something went wrong on our side.')]
	])('keeps the details on screen with a problem line when %s', async (_, error) => {
		const { mine, posts } = make(error);
		await mine.load();
		expect(mine.status).toBe('confirm-details');
		await mine.confirmDetails();
		expect(posts).toEqual([]);
		expect(mine.status).toBe('confirm-details');
		expect(mine.signupDetails).toEqual(SHOWN);
		expect(mine.detailProblem).toBe(error.message);
		expect(mine.sending).toBe(false);
	});
});
