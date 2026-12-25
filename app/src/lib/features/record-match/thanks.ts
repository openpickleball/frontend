/**
 * The thanks a player gets once a match they recorded was sent (frontend#912). Never show it for a
 * match that was not sent, and never say that the match counts.
 */
export const MATCH_THANKS = 'Thanks for helping build OPEN.';

/** A toast's words with the thanks after them. Give `text` with no period at its end. */
export const withThanks = (text: string): string => `${text}. ${MATCH_THANKS}`;
