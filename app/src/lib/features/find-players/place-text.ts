/**
 * The words and checks of the search by place on Players (frontend#1000). Nothing here says or
 * hints that a player was left out, or that nobody plays in a place, because the backend doesn't
 * say who is hidden.
 */
import { AGREEMENTS_REQUIRED_MESSAGE, waitText } from '#lib/api/index.js';
import { parsePlayerCode, type CityInput } from '#lib/domain/index.js';
import { PLAYERS_SEARCH_MESSAGES, isCode } from './player-search.svelte.js';
import { MIN_SEARCH_LENGTH, looksLikeCode, type PlaceQuery, type SearchFailure } from './search.js';

/** What is wrong with the city, or empty. A place that is a region alone can be searched. */
export function checkCity({ chosen }: CityInput): string {
	if (chosen === null) return 'Choose a city from the list.';
	if (chosen.region.trim() === '') {
		return "We can't search this city, because the list gives no region for it. Choose another city.";
	}
	return '';
}

/** What is wrong with the name, or empty. No name is fine. */
export function checkName(name: string): string {
	const text = name.trim();
	if (text === '') return '';
	if (isCode(text, looksLikeCode) || parsePlayerCode(text).ok) {
		return 'To find a player by OPEN Code, search by name or OPEN Code.';
	}
	if ([...text].length < MIN_SEARCH_LENGTH) {
		return 'Type at least 3 letters of a name, or leave it empty.';
	}
	return '';
}

/** "Austin, Texas", or "Texas" for the whole region. */
export const placeName = ({ city, region }: Pick<PlaceQuery, 'city' | 'region'>): string =>
	[city, region].filter(Boolean).join(', ');

export const resultsTitle = (query: PlaceQuery): string =>
	`Players in ${placeName(query)}${query.q ? ` · ${query.q}` : ''}`;

/**
 * How many are listed. The backend gives no total, so it doesn't read as one while there can be
 * others: more follow, or the list is as long as the backend makes it.
 */
export function countText(count: number, canBeMore: boolean): string {
	if (canBeMore) return `First ${count} players`;
	return `${count} ${count === 1 ? 'player' : 'players'} found`;
}

export function noneFound(query: PlaceQuery): string {
	const place = placeName(query);
	if (query.q) {
		return `No players found for that name in ${place}. Check the spelling, or leave the name empty.`;
	}
	return query.city
		? `No players found for ${place}. Try all of ${query.region}, or another place.`
		: `No players found for ${place}. Try another place.`;
}

/** Why a search failed. `seconds` is the wait after a 429, which can be hours. */
export function failureText(kind: SearchFailure, seconds: number): string {
	switch (kind) {
		case 'throttled':
			// It doesn't say that a search by name still works: the two share a limit too, and the
			// answer doesn't say which one is used up.
			return `${PLAYERS_SEARCH_MESSAGES.throttled} ${waitText(seconds)}.`;
		case 'signed-out':
			return PLAYERS_SEARCH_MESSAGES.signedOut;
		case 'offline':
			return PLAYERS_SEARCH_MESSAGES.offline;
		case 'held':
			return AGREEMENTS_REQUIRED_MESSAGE;
		case 'invalid':
			return 'That search is not valid. Try another place or name.';
		default:
			return PLAYERS_SEARCH_MESSAGES.generic;
	}
}
