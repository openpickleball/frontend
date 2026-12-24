import { describe, expect, it } from 'vitest';
import * as fc from 'fast-check';

/** What a property that is false from 10 up says when it fails. */
async function failure(parameters?: fc.Parameters<[number]>): Promise<string> {
	const property = fc.property(fc.integer(), (n) => n < 10);
	try {
		await fc.assert(property, parameters);
	} catch (error) {
		if (error instanceof Error) return error.message;
		throw error;
	}
	throw new Error('The property passed.');
}

/** The seed and the path in a failure, as a person copies them to replay it. */
function replayOf(message: string): { seed: number; path: string } {
	const found = /seed: (-?\d+), path: "([^"]+)"/.exec(message);
	if (!found) throw new Error(`No seed and path in: ${message}`);
	return { seed: Number(found[1]), path: found[2] };
}

/**
 * A failing property must say how to replay it. fast-check prints the seed, the path and the
 * shrunk counterexample by default, and the property tests rely on that instead of a fixed seed.
 */
describe('a failing property', () => {
	it('reports its seed, path and shrunk counterexample', async () => {
		const message = await failure();
		expect(message).toContain('Counterexample: [10]');
		expect(replayOf(message).path).not.toBe('');
	});

	it('replays the same counterexample from its seed and path', async () => {
		const replay = await failure(replayOf(await failure()));
		expect(replay).toContain('Property failed after 1 tests');
		expect(replay).toContain('Counterexample: [10]');
	});
});
