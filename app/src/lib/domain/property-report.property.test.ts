import { describe, expect, it } from 'vitest';
import fc from 'fast-check';

/**
 * A failing property must say how to replay it. fast-check prints the seed, the path and the
 * shrunk counterexample by default, and the property tests rely on that instead of a fixed seed.
 */
describe('a failing property', () => {
	it('reports its seed, path and shrunk counterexample', () => {
		const details = fc.check(fc.property(fc.integer(), (n) => n < 10));
		expect(details.failed).toBe(true);
		expect(details.counterexample).toEqual([10]);
		const message = fc.defaultReportMessage(details) ?? '';
		expect(message).toContain('seed');
		expect(message).toContain('path');
		expect(message).toContain('Counterexample');
	});

	it('replays the same counterexample from its seed and path', () => {
		const property = fc.property(fc.integer(), (n) => n < 10);
		const first = fc.check(property);
		const replay = fc.check(property, { seed: first.seed, path: first.counterexamplePath ?? '' });
		expect(replay.failed).toBe(true);
		expect(replay.counterexample).toEqual(first.counterexample);
	});
});
