import { describe, expect, it } from 'vitest';
import { callbackProblem, signedInProblem } from './provider-errors';

const CODES = [
	'cancelled',
	'denied',
	'unknown',
	'signup_closed',
	'permission_denied',
	'reauthentication_required',
	'connected_other',
	'rate_limited'
];

describe('callbackProblem', () => {
	it.each(CODES)('has words for %s, to sign in and to connect', (code) => {
		for (const connect of [true, false]) {
			const { title, detail } = callbackProblem(code, connect);
			expect(title).toMatch(/\.$/);
			expect(detail).toMatch(/\.$/);
			expect(title + detail).not.toContain(code);
		}
	});

	it('says that nothing changed after a connect was cancelled', () => {
		expect(callbackProblem('cancelled', true).title).toBe('Nothing was connected.');
		expect(callbackProblem('cancelled', false).title).toBe('You stopped the sign-in.');
	});

	it.each(['made_up', '', '<b>made up</b>', 'constructor', '__proto__'])(
		'gives the words for unknown for %j, and never the value',
		(code) => {
			expect(callbackProblem(code, false)).toEqual(callbackProblem('unknown', false));
			expect(callbackProblem(code, true)).toEqual(callbackProblem('unknown', true));
		}
	);

	it('does not say to start again when nothing is left to finish', () => {
		expect(callbackProblem('signup_gone', false)).toEqual({
			title: "There's no sign-in to finish here.",
			detail: "It may have ended, or it's already done."
		});
	});

	it('asks to wait a minute after too many tries', () => {
		expect(callbackProblem('rate_limited', false)).toEqual({
			title: 'Too many sign-ins right now.',
			detail: 'Wait a minute, then try again. You can also sign in another way.'
		});
		expect(callbackProblem('rate_limited', true)).toEqual({
			title: 'Nothing was connected.',
			detail:
				'There were too many tries. Wait a minute, then start again from Password and security.'
		});
	});
});

describe('signedInProblem', () => {
	it('asks to wait a minute after too many tries', () => {
		expect(signedInProblem('rate_limited')).toEqual({
			title: 'Too many tries right now.',
			detail: "You're still signed in to OPEN. Wait a minute, then try again."
		});
	});

	// A return that is reloaded or sent twice ends in `unknown`, while the first one signed them in.
	it.each(['unknown', 'made_up'])('says first that they are signed in, for %s', (code) => {
		expect(signedInProblem(code)).toEqual({
			title: "You're signed in to OPEN.",
			detail:
				'Something went wrong on the way back, or it took too long. If you were connecting an account, check in Password and security whether it worked.'
		});
	});
});
