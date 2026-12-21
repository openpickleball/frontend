import { resolve } from '$app/paths';
import { navigating } from '$app/state';
import { ROUTES } from '#lib/domain/index.js';

/**
 * Whether a navigation away from /record is under way, such as the Simple layout's Back to Home.
 * A send that lands then does only its bookkeeping: no ending, no goto and no focus, which would
 * undo the player's navigation (frontend#761). The component tests' router stand-in may have no
 * `navigating`, hence the `?.`.
 */
export function leavingRecord(): boolean {
	const to = navigating?.to;
	return to != null && to.url.pathname !== resolve(ROUTES.record);
}
