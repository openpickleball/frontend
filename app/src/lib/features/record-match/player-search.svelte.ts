/**
 * The name search of one player slot: the shared engine from find-players, with the record form's
 * own wording, which points to entering the player's OPEN code instead.
 */
import {
	PlayerSearch as Engine,
	type PlayerSearchOptions as EngineOptions,
	type SearchMessages
} from '#lib/features/find-players/index.js';

export { nameMatches, type SearchStatus } from '#lib/features/find-players/index.js';

/** The record form waits a little less than the Players page. */
export const SEARCH_DELAY = 250;

export const RECORD_SEARCH_MESSAGES: SearchMessages = {
	empty: 'No players found. Check the spelling or enter their OPEN code.',
	throttled: 'Too many searches. Try again',
	signedOut: "You're signed out. Sign in again to search, or enter their OPEN code.",
	offline: "We can't reach the server. Check your connection, or enter their OPEN code.",
	invalid: 'That search is not valid. Try a different name, or enter their OPEN code.',
	generic: "We couldn't search just now. Try again, or enter their OPEN code."
};

export type PlayerSearchOptions = Omit<EngineOptions, 'messages' | 'code'>;

export class PlayerSearch extends Engine {
	constructor(options: PlayerSearchOptions = {}) {
		super({ delay: SEARCH_DELAY, ...options, messages: RECORD_SEARCH_MESSAGES });
	}
}
