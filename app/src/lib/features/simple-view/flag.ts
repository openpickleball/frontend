import { PUBLIC_API_MOCK } from '$app/env/public';

/** Simple view stays hidden from players until frontend#764 sets this to true. */
export const SIMPLE_VIEW_RELEASED = false;

/** Offered once released. Before that, only in a build with the API mocks on. */
export function offered(released: boolean, mocks: boolean): boolean {
	return released || mocks;
}

/**
 * Offered to players once released. Before that, only builds with the API mocks on (dev and e2e,
 * never shipped) offer it. The mock test is the one in `src/hooks.client.ts`: `__API_MOCKS__` is
 * `false` in an `off` build, so this folds to `false` there and a stored choice changes nothing.
 */
export const simpleViewOffered: boolean = offered(
	SIMPLE_VIEW_RELEASED,
	__API_MOCKS__ && PUBLIC_API_MOCK !== 'off'
);
