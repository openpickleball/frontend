/**
 * `scoreCapProblem`, the one rule for a score cap: Record a match and the results upload both use it.
 */
import { expect, it } from 'vitest';
import { GAME_TARGETS } from './models';
import { scoreCapProblem } from './scores';

const WRONG = 'Enter a score cap above the game target, or none.';

it('has no problem with no cap', () => {
	for (const target of GAME_TARGETS) expect(scoreCapProblem(null, target)).toBeNull();
});

it.each([
	[12, 11, null],
	[15, 11, null],
	[22, 21, null],
	[11, 11, WRONG],
	[10, 11, WRONG],
	[15, 15, WRONG],
	[15, 21, WRONG],
	[-5, 11, WRONG],
	[15.5, 11, WRONG],
	[NaN, 11, WRONG],
	['15', 11, WRONG]
] as const)('a cap of %s for games to %s: %s', (cap, target, problem) => {
	expect(scoreCapProblem(cap, target)).toBe(problem);
});
