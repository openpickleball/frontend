import { goto } from '$app/navigation';
import { resolve } from '$app/paths';
import { authorizeNext, leadsToLink, safeNext } from './guard.js';
import { loadPage } from './page-load.js';

/**
 * Go where the player was headed once they are signed in: `next` from the query string, but
 * only a path on this site, otherwise home. The backend's authorize address is loaded from the
 * server, because it is not a page of the app. Sign in and sign up both use it.
 *
 * A link page or an invite takes the place of the sign-in page in the history, whose
 * address holds the request or the invite's key.
 * Every other page adds an entry, as before, unless `replace` is set: the page a provider sends the
 * player back to would only send them on again.
 */
export function goAfterSignIn(
	search: Pick<URLSearchParams, 'get'>,
	{ replace = false }: { replace?: boolean } = {}
): Promise<void> {
	const authorize = authorizeNext(search.get('next'));
	if (authorize) {
		loadPage(authorize);
		return Promise.resolve();
	}
	const next = safeNext(search.get('next')) ?? '/';
	// If that page can't be opened, go home rather than leave a signed-in player on Sign in.
	if (replace || leadsToLink(next)) {
		const inPlace = { replaceState: true };
		// eslint-disable-next-line svelte/no-navigation-without-resolve -- safeNext() allows only same-site paths
		return goto(next, inPlace).catch(() => goto(resolve('/'), inPlace));
	}
	// eslint-disable-next-line svelte/no-navigation-without-resolve -- safeNext() allows only same-site paths
	return goto(next).catch(() => goto(resolve('/')));
}
