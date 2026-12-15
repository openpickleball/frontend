/**
 * A long or huge `Retry-After`: the error keeps only a safe whole number of seconds, and the
 * sign-in alert names a long wait in hours, as every other wait does.
 */
import { describe, expect, it } from 'vitest';
import { AppError, toAppError } from '#lib/api/index.js';
import { lockoutMessage } from './forms';

function throttled(retryAfter: number): AppError {
	return new AppError({
		kind: 'throttled',
		status: 429,
		code: 'throttled',
		message: 'Too many attempts. Wait a moment and try again.',
		fields: {},
		retryAfter
	});
}

const detail = (wait: string) =>
	`This happens after too many wrong passwords. Try again ${wait}, or reset your password to sign in right away.`;

describe('a long wait', () => {
	it('leaves retryAfter unset when the header is too big to be a safe integer', () => {
		const response = new Response(null, {
			status: 429,
			headers: { 'Content-Type': 'application/json', 'Retry-After': '99999999999999999999999' }
		});
		expect(toAppError({ status: 429 }, response).retryAfter).toBeUndefined();
	});

	it.each([
		[60, 'in a minute'],
		[3540, 'in 59 minutes'],
		[3599, 'in 1 hour'],
		[3600, 'in 1 hour'],
		[3601, 'in 2 hours'],
		[86400, 'in 24 hours']
	])('names %i seconds as %s', (seconds, wait) => {
		expect(lockoutMessage(throttled(seconds)).detail).toBe(detail(wait));
	});
});
