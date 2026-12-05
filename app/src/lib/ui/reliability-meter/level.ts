/**
 * A reliability of 60 or more counts as reliable (owner decision, frontend#449). The only place
 * the number lives: the meter's color and level both come from it.
 */
export const RELIABLE_FROM = 60;

/** True when a reliability, 0 to 100 as the backend sends it, counts as reliable. */
export function isReliable(value: number): boolean {
	return value >= RELIABLE_FROM;
}
