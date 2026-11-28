import { describe, expect, it } from 'vitest';
import { AppError } from '#lib/api/index.js';
import { lockoutMessage } from './forms';

function throttled(retryAfter?: number): AppError {
	return new AppError({
		kind: 'throttled',
		status: 429,
		code: 'throttled',
		message: 'Too many attempts. Wait a moment and try again.',
		fields: {},
		...(retryAfter === undefined ? {} : { retryAfter })
	});
}

describe('lockoutMessage', () => {
	it('says sign-in is paused', () => {
		expect(lockoutMessage(throttled()).title).toBe('Sign-in is paused for now.');
	});

	it('says why, for how long at most, and that a reset gets the player in, with no wait known', () => {
		expect(lockoutMessage(throttled()).detail).toBe(
			'This happens after too many wrong passwords. It can last a while, up to an hour. Reset your password to sign in right away.'
		);
	});

	it.each([
		[1, 'about a minute'],
		[60, 'about a minute'],
		[61, 'about 2 minutes'],
		[300, 'about 5 minutes'],
		[3600, 'about 60 minutes']
	])('names the wait for %i seconds as %s, and still offers the reset', (seconds, wait) => {
		expect(lockoutMessage(throttled(seconds)).detail).toBe(
			`This happens after too many wrong passwords. Try again in ${wait}, or reset your password to sign in right away.`
		);
	});

	it('treats a wait of 0 as about a minute', () => {
		expect(lockoutMessage(throttled(0)).detail).toContain('Try again in about a minute');
	});
});
