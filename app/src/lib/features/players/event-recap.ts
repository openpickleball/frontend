import type { ChartUnlockProps } from '#lib/ui/chart/index.js';
import { matchCount, tilesOf, type RecapTile } from './recap.js';
import type { EventRecap } from './types.js';

/**
 * The words of the event recap (frontend#915), on top of what every recap shares. It never says "so
 * far" or to play more, because the app doesn't know whether the event is over.
 */

export const EVENT_PAGE_NAME = 'Event recap';

/**
 * The figures of a ready recap. A part with nothing in it is left out. A card says "One event" until
 * the player turns the event's name on, because it can show where they were.
 */
export const eventTiles = (recap: EventRecap): RecapTile[] =>
	tilesOf(recap, {
		kicker: 'One event',
		said: 'at one event',
		file: 'event',
		event: recap.event.name.trim() || undefined
	});

/** What a sparse recap says, with the numbers as sent. */
export const eventUnlock = ({
	matchesPlayed,
	minimum
}: EventRecap): Pick<ChartUnlockProps, 'text' | 'unlock'> => ({
	text: `OPEN has ${matchCount(matchesPlayed)} for your recap of this event.`,
	unlock: `A recap needs ${minimum} matches.`
});

/**
 * With no recap. The backend answers alike for an event that doesn't exist and one where the player
 * has no match to show, so it never says which.
 */
export const NO_EVENT_RECAP: Pick<ChartUnlockProps, 'text' | 'unlock'> = {
	text: "There's no recap for this event.",
	unlock:
		'A recap counts your matches in the event. Pending, disputed, voided and on hold matches are left out.'
};
