import { navigating } from '$app/state';

/**
 * Whether a navigation is under way: the Simple layout's Back to Home, or "Fix and record again" to
 * another `/record?fix=`. Shallow steps are no navigation. A send that lands then does only its
 * bookkeeping: no ending, no goto and no focus, which would undo the player's navigation
 * (frontend#761). The component tests' router stand-in may have no `navigating`, hence the `?.`.
 */
export function leavingRecord(): boolean {
	return navigating?.to != null;
}
