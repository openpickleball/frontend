/**
 * Review round 2, B4: `failedOnHold` decided from the hold alone. With no kind it said yes to any
 * failure (a lost connection too), and it said yes while the hold's own read had failed. It now
 * decides from the screen's own error, and only while the notice asks the player to accept.
 */
import { afterEach, describe, expect, it } from 'vitest';
import { agreements, failedOnHold } from './agreements.svelte';

afterEach(() => agreements.reset());

describe('failedOnHold', () => {
	it('is false without the screen’s own error', () => {
		agreements.status = 'held';
		expect(failedOnHold(undefined)).toBe(false);
		expect(failedOnHold(null)).toBe(false);
	});

	it('is false for a lost connection or a server error while held', () => {
		agreements.status = 'held';
		expect(failedOnHold('network')).toBe(false);
		expect(failedOnHold('server')).toBe(false);
	});

	it('is false when the hold could not be read', () => {
		agreements.status = 'error';
		expect(failedOnHold('forbidden', 'agreements_required')).toBe(false);
	});

	it('is false for another refusal the code names', () => {
		agreements.status = 'held';
		expect(failedOnHold('forbidden', 'mfa_required')).toBe(false);
	});

	it('is true for the hold’s refusal while held', () => {
		agreements.status = 'held';
		expect(failedOnHold('forbidden')).toBe(true);
		expect(failedOnHold('forbidden', 'agreements_required')).toBe(true);
	});
});
