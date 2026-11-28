/**
 * `Retry-After` is delta seconds or an IMF-fixdate in GMT (RFC 9110). Anything else, including
 * text a lenient date parser would accept and a date with no zone, leaves `retryAfter` unset.
 */
import { describe, expect, it } from 'vitest';
import { toAppError } from './errors';

function withRetry(value: string): Response {
	return new Response(null, {
		status: 429,
		headers: { 'Content-Type': 'application/json', 'Retry-After': value }
	});
}

const retryAfter = (value: string) => toAppError({ status: 429 }, withRetry(value)).retryAfter;

describe('Retry-After formats', () => {
	it.each(['in 5', 'abc 5', 'soon 2026', 'Nov 5'])('leaves %j unset', (value) => {
		expect(retryAfter(value)).toBeUndefined();
	});

	it('leaves a date with no zone unset', () => {
		const at = new Date(Date.now() + 120_000).toUTCString().replace(/ GMT$/, '');
		expect(retryAfter(at)).toBeUndefined();
	});

	it('leaves an asctime date unset', () => {
		expect(retryAfter('Sun Nov  6 08:49:37 2094')).toBeUndefined();
	});

	it('leaves an obsolete RFC 850 date unset', () => {
		expect(retryAfter('Sunday, 06-Nov-94 08:49:37 GMT')).toBeUndefined();
	});

	it('reads an IMF-fixdate in GMT', () => {
		const at = new Date(Date.now() + 120_000).toUTCString();
		const seconds = retryAfter(at);
		expect(seconds).toBeGreaterThanOrEqual(119);
		expect(seconds).toBeLessThanOrEqual(121);
	});
});
