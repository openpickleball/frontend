import { describe, expect, it } from 'vitest';
import { SIMPLE_VIEW_RELEASED, offered, simpleViewOffered } from './flag.js';

describe('the Simple view release flag', () => {
	it('stays off until frontend#764 turns Simple view on for players', () => {
		expect(SIMPLE_VIEW_RELEASED, 'frontend#764 sets this to true, nothing else').toBe(false);
	});

	it('is offered once released, whatever the build', () => {
		expect(offered(true, false)).toBe(true);
		expect(offered(true, true)).toBe(true);
	});

	it('is offered before the release only in a build with the API mocks on', () => {
		expect(offered(false, true)).toBe(true);
		expect(offered(false, false)).toBe(false);
	});

	it('is not offered in the tests, which run with the mocks off', () => {
		expect(simpleViewOffered).toBe(false);
	});
});
