import { expect, it } from 'vitest';
import { capOf } from './score-cap.js';

it.each([
	['', null],
	['  ', null],
	['15', 15],
	[' 15 ', 15],
	['1500', 1500],
	['-5', -5],
	['15.5', NaN],
	['1e2', NaN],
	['abc', NaN]
])('reads "%s" as %s', (text, cap) => {
	expect(capOf(text)).toBe(cap);
});
