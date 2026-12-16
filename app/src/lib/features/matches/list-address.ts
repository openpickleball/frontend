import { resolve } from '$app/paths';
import { ROUTES } from '#lib/domain/index.js';

/**
 * The address of the signed-in player's match list, with `query` (such as `?show=needs-you`)
 * after it. The list lives under the player (`/players/{code}/matches`). With no code yet, a
 * player with no player profile for instance, it is `/matches`, which keeps the old behavior.
 */
export function matchesAddress(code: string | null, query = ''): string {
	const path = code ? resolve(ROUTES.playerMatches, { code }) : resolve(ROUTES.matches);
	return `${path}${query}`;
}
