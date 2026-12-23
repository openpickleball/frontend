import { canShareData, openShareMenu } from '#lib/ui/share.js';

/**
 * A player's link, to share or scan (frontend#898). It holds the OPEN Code and nothing else. The
 * address is the live app's, not this page's, so a link shared from any build opens the profile.
 */
export const profileLink = (code: string) => `https://app.openpb.org/players/${code}`;

/** What goes with the link. Never a name or a rating. */
export const SHARE_PROFILE_TEXT = 'My OPEN Pickleball profile';

const data = (url: string): ShareData => ({ text: SHARE_PROFILE_TEXT, url });

/** Whether this device has a share menu that takes the link. */
export const canShareLink = (url: string): boolean => canShareData(data(url));

/** Open the share menu. False when it failed. Closing it is not a failure. */
export const shareLink = (url: string): Promise<boolean> => openShareMenu(data(url));
