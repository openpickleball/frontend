import { holdsLinkAddress } from './guard.js';

/**
 * When the app opens at an address that holds a link request or an organizer's invite, itself or in
 * `next`: no API call from this page load passes that address on in a Referer. Such a page sets the
 * same policy, but only once it renders, after the first session calls. `init` calls this first. The
 * first requests for the app's own files come before it, so they can still carry the address.
 */
export function hideAddress(
	url: Pick<URL, 'pathname' | 'search'>,
	document: Pick<Document, 'createElement' | 'head'>
): void {
	if (!holdsLinkAddress(url)) return;
	const meta = document.createElement('meta');
	meta.name = 'referrer';
	meta.content = 'no-referrer';
	document.head.append(meta);
}
