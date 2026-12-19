import { preloadCode } from '$app/navigation';
import { ROUTES } from '#lib/domain/index.js';
import { enforceGuard, session } from '#lib/features/auth/index.js';
import type { LayoutLoad } from './$types';

// Single-page app: the build is static and the browser renders every route.
export const ssr = false;

// Reads the session once, then sends signed-out players to sign in (and signed-in players
// away from the sign-in, sign-up and reset-request pages). `url` makes this run again on every
// navigation.
export const load: LayoutLoad = async ({ url }) => {
	await enforceGuard(url);
	// A sign out with no connection ends on the sign-out page, whose code can't be loaded then
	// (frontend#652). Nothing waits for it, and the next navigation tries again after a failure.
	if (session.isSignedIn) preloadCode(ROUTES.signOut).catch(() => {});
};
