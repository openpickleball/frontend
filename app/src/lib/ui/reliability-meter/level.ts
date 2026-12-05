/**
 * A reliability of 60 or more counts as reliable (owner decision, frontend#449). The only place
 * the number lives: the meter's color and level both come from it.
 */
export const RELIABLE_FROM = 60;

/**
 * A reliability, 0 to 100 as the backend sends it, rounded once to the whole number the meter
 * shows. The number, the fill and the level all use it, so they never disagree.
 */
export function roundReliability(value: number): number {
	return Math.round(value);
}

/** True when a reliability, once rounded, counts as reliable. */
export function isReliable(value: number): boolean {
	return roundReliability(value) >= RELIABLE_FROM;
}
