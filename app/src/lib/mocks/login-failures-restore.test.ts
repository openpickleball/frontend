/**
 * A saved mock state with a `loginFailures` of another shape loses only that field, so a login
 * after restoring it still works.
 */
import { afterEach, describe, expect, it } from 'vitest';
import { MOCK_PASSWORD, VERIFIED_EMAIL } from './fixtures';
import { mockStore } from './store';

afterEach(() => {
	mockStore.reset();
});

function snapshotWith(loginFailures: unknown): string {
	const state = JSON.parse(mockStore.snapshot()) as Record<string, unknown>;
	return JSON.stringify({ ...state, loginFailures });
}

describe('restoring loginFailures', () => {
	it.each([
		['a string', 'x'],
		['an array', [1, 2]],
		['null', null],
		['a record of strings', { [VERIFIED_EMAIL]: 'x' }],
		['a record of string arrays', { [VERIFIED_EMAIL]: ['x'] }]
	])('drops %s and still signs in', (_name, value) => {
		expect(mockStore.restore(snapshotWith(value))).toBe(true);
		expect(() => mockStore.login(VERIFIED_EMAIL, MOCK_PASSWORD)).not.toThrow();
		expect(mockStore.state.session?.email).toBe(VERIFIED_EMAIL);
	});

	it('keeps a record of number arrays', () => {
		const at = Date.now() / 1000;
		const failures = { [VERIFIED_EMAIL]: [at, at, at, at, at] };
		expect(mockStore.restore(snapshotWith(failures))).toBe(true);
		expect(mockStore.login(VERIFIED_EMAIL, MOCK_PASSWORD)).toBe('locked');
	});
});
