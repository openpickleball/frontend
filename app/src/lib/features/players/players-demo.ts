import { PILOT_OPEN } from '#lib/pilot.js';
import { DEMONSTRATION_TEXT } from '#lib/ui/demonstration-badge/index.js';

/** The Demonstration sentence on the Players page, for the rankings and the search results. */
export const PLAYERS_DEMO = PILOT_OPEN
	? DEMONSTRATION_TEXT
	: 'These ranks and ratings are for trying things out while the rating method is being built.';
