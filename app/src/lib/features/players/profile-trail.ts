import { resolve } from '$app/paths';
import { ROUTES } from '#lib/domain/index.js';
import type { TrailItem } from '#lib/ui/breadcrumb/index.js';

/**
 * The breadcrumb trail of a player page (frontend#618). Your own pages start at Home, another
 * player's at Players then the player. `steps` are the page's own steps after that, the last one
 * being the page. With no steps, the player is the page. `name` is null while the profile loads,
 * which holds the name's place with a skeleton.
 */
export function playerTrail({
	own,
	code,
	name,
	steps = []
}: {
	own: boolean;
	code: string;
	name: string | null;
	steps?: readonly TrailItem[];
}): TrailItem[] {
	if (own) return [{ label: 'Home', href: resolve(ROUTES.home) }, ...steps];
	const player: TrailItem =
		name === null
			? { label: '', loading: true }
			: { label: name, href: steps.length > 0 ? resolve(ROUTES.player, { code }) : undefined };
	return [{ label: 'Players', href: resolve(ROUTES.players) }, player, ...steps];
}
