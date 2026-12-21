import { describe, expect, it } from 'vitest';
import { isGuardedPath, redirectFor, safeNext } from './guard';

const at = (path: string) => new URL(path, 'http://localhost');

describe('Get help in Simple view (frontend#763)', () => {
	it('is a signed-in page, so a signed-out visitor goes to sign in and back', () => {
		expect(isGuardedPath('/help')).toBe(true);
		expect(redirectFor(at('/help'), false)).toBe('/account/login?next=%2Fhelp');
		expect(safeNext('/help')).toBe('/help');
		expect(redirectFor(at('/help'), true)).toBeNull();
	});
});
