/**
 * The words for a chart that has nothing or too little to show yet (frontend#787, "Data reality
 * plan" in the backend's Insights plan). Community progress is printed as the API sends it: never
 * rounded, added to or compared.
 */

/** What a chart says when the API sends no community count yet. */
export const COMMUNITY_START = "We're just getting started.";

/** What a chart says when a group figure is held back to keep one player from being picked out. */
export const GROUP_WITHHELD = 'Not enough players yet to show this without pointing at someone.';

/**
 * The community progress line: the API's floor ("30 or more so far.") as sent, or
 * `COMMUNITY_START` when it sends none. The API sends whole numbers only.
 */
export function progressText(atLeast: number | null): string {
	return atLeast === null ? COMMUNITY_START : `${String(atLeast)} or more so far.`;
}
