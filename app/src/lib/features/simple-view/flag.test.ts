import { describe, expect, it } from 'vitest';
import { SIMPLE_VIEW_RELEASED, offered, simpleViewOffered } from './flag.js';

describe('the Simple view release flag', () => {
	it('is on for players since frontend#764', () => {
		expect(SIMPLE_VIEW_RELEASED, 'frontend#764 released Simple view to players').toBe(true);
	});

	it('is offered once released, whatever the build', () => {
		expect(offered(true, false)).toBe(true);
		expect(offered(true, true)).toBe(true);
	});

	it('is offered before the release only in a build with the API mocks on', () => {
		expect(offered(false, true)).toBe(true);
		expect(offered(false, false)).toBe(false);
	});

	it('is offered in the tests too, which run with the mocks off, because it is released', () => {
		expect(simpleViewOffered).toBe(true);
	});
});
