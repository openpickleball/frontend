import { PUBLIC_API_MOCK } from '$app/env/public';

/** Simple view is released to players (frontend#764). Tests that need it hidden mock this module. */
export const SIMPLE_VIEW_RELEASED = true;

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
