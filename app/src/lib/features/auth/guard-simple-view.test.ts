import { describe, expect, it } from 'vitest';
import { isGuardedPath, redirectFor, safeNext } from './guard';

const at = (path: string) => new URL(path, 'http://localhost');

describe('the "Simple view is on" page (frontend#758)', () => {
	it('is a signed-in page, so a signed-out visitor goes to sign in and back', () => {
		expect(isGuardedPath('/simple-view')).toBe(true);
		expect(redirectFor(at('/simple-view'), false)).toBe('/account/login?next=%2Fsimple-view');
		expect(safeNext('/simple-view')).toBe('/simple-view');
		expect(redirectFor(at('/simple-view'), true)).toBeNull();
	});
});
