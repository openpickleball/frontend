import { welcomeVisitor } from '#lib/features/auth/index.js';
import { FORMAT_PARAM } from '#lib/features/players/index.js';
import type { PageLoad } from './$types';

// As at a player's link: a visitor who is plainly signed out gets the welcome, for every code alike.
// The page itself reads the club, so a visit asks nothing about it. `format` is the pick for its rankings.
export const load: PageLoad = async ({ url }) => ({
	welcome: await welcomeVisitor(url),
	format: url.searchParams.get(FORMAT_PARAM)
});
