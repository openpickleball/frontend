import { welcomeVisitor } from '#lib/features/auth/index.js';
import type { PageLoad } from './$types';

// A visitor who is plainly signed out gets the welcome (frontend#897). The root layout reads
// `welcome` too, for a page with no nav.
export const load: PageLoad = async ({ url }) => ({ welcome: await welcomeVisitor(url) });
