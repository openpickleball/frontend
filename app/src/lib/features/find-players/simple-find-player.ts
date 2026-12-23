/** Find a player in Simple view (frontend#762): the page's own words. */
import { MIN_SEARCH_LENGTH, type PlayerHit } from './search.js';

/** Text too short to search. The number is the shortest search the backend takes. */
export const SHORT_SEARCH = `Type at least ${MIN_SEARCH_LENGTH} letters of a name, or the whole OPEN Code.`;

/** No player has the whole OPEN code: the standard page's sentence, then what to try next. */
export const SIMPLE_CODE_NOT_FOUND =
	'No player has that OPEN Code. Check the code, or search by name.';

/** Part of an OPEN code: the standard page's hint. */
export const CODE_PARTIAL = 'Enter the whole OPEN Code, like P-XXXX-XXXX.';

/** The results heading: "1 player found", "4 players found". */
export function foundText(count: number): string {
	return `${count} ${count === 1 ? 'player' : 'players'} found`;
}

/** "City, Region", only the parts the backend sent, else nothing. */
export function placeText(hit: PlayerHit): string {
	return [hit.city, hit.region].filter(Boolean).join(', ');
}
