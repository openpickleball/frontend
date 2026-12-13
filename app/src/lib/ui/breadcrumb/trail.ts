/** One step of a breadcrumb trail. The last one is the page itself and has no `href`. */
export type TrailItem = {
	label: string;
	/** Already resolved, for example with `resolve(ROUTES.players)`. */
	href?: string;
	/** A step whose name is still loading: a skeleton holds its place, so nothing jumps. */
	loading?: boolean;
};
