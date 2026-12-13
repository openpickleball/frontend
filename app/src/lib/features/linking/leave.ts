import { loadPage } from '#lib/features/auth/index.js';

/** Long enough for a slow connection, short enough that nobody is left with a dead page. */
const STILL_HERE_MS = 5000;

/**
 * Leave the app for `address`. Loading it can end with the browser still here, for example when the
 * link opens another app. Then `onstay` runs after a few seconds. Gives a function that stops the
 * wait, for when the page goes away. Throws when the browser refuses the address.
 */
export function leave(address: string, onstay: () => void): () => void {
	loadPage(address);
	const timer = setTimeout(onstay, STILL_HERE_MS);
	return () => clearTimeout(timer);
}
