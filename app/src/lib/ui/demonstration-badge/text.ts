import { PILOT_OPEN } from '#lib/pilot.js';

/**
 * The words for a rating the backend calls a demonstration (frontend#911). They change when the
 * pilot opens. The names here follow the backend's field, not the words.
 */

/** The label itself: the badge, and the title of Simple view's notices. */
export const DEMONSTRATION_LABEL = PILOT_OPEN ? 'Pilot rating' : 'Demonstration';

/** What the label means, for any place, such as another player's page, a list or a chart. */
export const DEMONSTRATION_TEXT = PILOT_OPEN
	? 'Pilot ratings are calculated from real matches. Every match that counts helps build and improve OPEN, and confirmed matches will count when official ratings launch. These numbers may change as we refine the system.'
	: 'These numbers are for trying things out while the rating method is being built.';

/** What the label means beside the signed-in player's own ratings only. */
export const OWN_DEMONSTRATION_TEXT = PILOT_OPEN
	? 'Your pilot rating is calculated from your real matches. Every match that counts helps build and improve OPEN, and your confirmed matches will count when official ratings launch. Your number may change as we refine the system.'
	: DEMONSTRATION_TEXT;

/** The word inside a sentence: "It is a demonstration rating." */
export const RATING_KIND = PILOT_OPEN ? 'pilot' : 'demonstration';

/** The words on a share picture. */
export const RATING_KIND_LABEL = PILOT_OPEN ? 'Pilot rating' : 'Demonstration rating';
