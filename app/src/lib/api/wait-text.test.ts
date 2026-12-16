import { describe, expect, it } from 'vitest';
import { waitText } from './errors';

describe('waitText', () => {
	it('words a wait', () => {
		expect(waitText(null)).toBe('in a minute');
		expect(waitText(0)).toBe('in a minute');
		expect(waitText(1)).toBe('in 1 second');
		expect(waitText(30)).toBe('in 30 seconds');
		expect(waitText(59)).toBe('in a minute');
		expect(waitText(61)).toBe('in a minute');
		expect(waitText(120)).toBe('in 2 minutes');
		expect(waitText(300)).toBe('in 5 minutes');
		expect(waitText(3541)).toBe('in 1 hour');
		expect(waitText(3600)).toBe('in 1 hour');
		expect(waitText(7200)).toBe('in 2 hours');
	});
});
