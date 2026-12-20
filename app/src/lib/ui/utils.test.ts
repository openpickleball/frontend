import { describe, expect, it } from 'vitest';
import { cn } from './utils.js';

describe('cn and the Simple view spacing token', () => {
	it('knows simple-inline is spacing, so a later padding replaces it', () => {
		expect(cn('px-simple-inline', 'px-0')).toBe('px-0');
		expect(cn('px-simple-inline py-3', 'p-4')).toBe('p-4');
		expect(cn('px-0', 'px-simple-inline')).toBe('px-simple-inline');
	});
});
