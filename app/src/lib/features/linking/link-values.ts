/** The two values of a link request that come from outside the app: its handle and its answer. */

/**
 * The handle from the page's address, or null when it can't be one. The backend makes it: 43
 * characters that are safe in a URL. Anything else has no request, so there is nothing to ask for.
 */
export function linkHandle(raw: string | null): string | null {
	return raw !== null && /^[A-Za-z0-9_-]{43}$/.test(raw) ? raw : null;
}

/**
 * The address to open after an answer, only if it is a full `https` address. Otherwise null: the
 * app never runs a script, opens another program or stays on its own site for it.
 */
export function httpsAddress(raw: unknown): string | null {
	if (typeof raw !== 'string') return null;
	try {
		// Not `URL.parse`: Safari before 18 doesn't have it.
		const url = new URL(raw);
		return url.protocol === 'https:' ? url.href : null;
	} catch {
		return null;
	}
}
