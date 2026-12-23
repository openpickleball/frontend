/**
 * A player's link, to share or scan (frontend#898). It holds the OPEN Code and nothing else. The
 * address is the live app's, not this page's, so a link shared from any build opens the profile.
 */
export const profileLink = (code: string) => `https://app.openpb.org/players/${code}`;

/** What goes with the link. Never a name or a rating. */
export const SHARE_PROFILE_TEXT = 'My OPEN Pickleball profile';

/** Whether this device has a share menu that takes the link. */
export function canShareLink(url: string): boolean {
	if (typeof navigator.share !== 'function') return false;
	return (
		typeof navigator.canShare !== 'function' ||
		navigator.canShare({ text: SHARE_PROFILE_TEXT, url })
	);
}

/** Open the share menu. False when it failed. Closing it is not a failure. */
export async function shareLink(url: string): Promise<boolean> {
	try {
		await navigator.share({ text: SHARE_PROFILE_TEXT, url });
		return true;
	} catch (error) {
		return error instanceof DOMException && error.name === 'AbortError';
	}
}
