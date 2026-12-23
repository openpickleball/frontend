import { PILOT_OPEN } from '#lib/pilot.js';

/**
 * The thanks a player gets once a match they recorded was sent (frontend#912). Null until OPEN's
 * pilot opens. Never show it for a match that was not sent, and never say that the match counts.
 */
export const MATCH_THANKS: string | null = PILOT_OPEN ? 'Thanks for helping build OPEN.' : null;

/** A toast's words with the thanks after them. Give `text` with no period at its end. */
export function withThanks(text: string): string {
	return MATCH_THANKS ? `${text}. ${MATCH_THANKS}` : text;
}
