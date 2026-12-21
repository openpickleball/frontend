import { describe, expect, it } from 'vitest';
import { greeting, waitingText } from './simple-home.js';

// Simple Home's words (frontend#759). Made-up names only.
describe('greeting', () => {
	it('uses the first name', () => {
		expect(greeting('Wren', 'Wren Hollis')).toBe('Hello, Wren');
	});

	it('falls back to the display name, then to Hello alone', () => {
		expect(greeting('', 'W. Hollis')).toBe('Hello, W. Hollis');
		expect(greeting('', null)).toBe('Hello');
		expect(greeting('  ', '')).toBe('Hello');
	});
});

describe('waitingText', () => {
	it('says one match, or how many', () => {
		expect(waitingText(1)).toBe('1 match is waiting for you to check.');
		expect(waitingText(2)).toBe('2 matches are waiting for you to check.');
		expect(waitingText(12)).toBe('12 matches are waiting for you to check.');
	});
});
