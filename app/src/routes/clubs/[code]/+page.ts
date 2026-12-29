import { welcomeVisitor } from '#lib/features/auth/index.js';
import type { PageLoad } from './$types';

// As at a player's link: a visitor who is plainly signed out gets the welcome, for every code alike.
// The page itself reads the club, so a visit asks nothing about it.
export const load: PageLoad = async ({ url }) => ({ welcome: await welcomeVisitor(url) });
