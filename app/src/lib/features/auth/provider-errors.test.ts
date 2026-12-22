import { describe, expect, it } from 'vitest';
import { callbackProblem } from './provider-errors';

const CODES = [
	'cancelled',
	'denied',
	'unknown',
	'signup_closed',
	'permission_denied',
	'reauthentication_required',
	'connected_other'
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
});
