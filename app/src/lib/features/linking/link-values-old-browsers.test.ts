/** Safari before 18 has no `URL.parse`. The answer is used up by then, so this must still work. */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { httpsAddress } from './link-values';

const parse = Object.getOwnPropertyDescriptor(URL, 'parse')!;

beforeEach(() => {
	Reflect.deleteProperty(URL, 'parse');
});
afterEach(() => {
	Object.defineProperty(URL, 'parse', parse);
});

describe('httpsAddress in a browser with no URL.parse', () => {
	it('still gives the https address to open', () => {
		expect('parse' in URL).toBe(false);
		const address = 'https://planner.example/back?code=made-up&state=x';
		expect(httpsAddress(address)).toBe(address);
	});

	it.each(['http://planner.example/', 'javascript:alert(1)', '/matches', 'https://', '', null])(
		'still gives null for %j',
		(raw) => {
			expect(httpsAddress(raw)).toBeNull();
		}
	);
});
