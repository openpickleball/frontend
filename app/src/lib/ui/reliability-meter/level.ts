/**
 * The backend's reliability level (`reliability_level`): new, building or reliable. The same
 * values as the API's `ReliabilityLevel`, which `ui` may not import. The app never
 * works a level out from the 0 to 100 number (hard rule 2). It shows the level it was sent.
 */
export type ReliabilityLevel = 'new' | 'building' | 'reliable';

/** The words for each level, as the backend names them. */
export const LEVEL_LABELS: Readonly<Record<ReliabilityLevel, string>> = {
	new: 'New',
	building: 'Building',
	reliable: 'Reliable'
};

/** How many of the three parts of the ring a level fills. */
export const LEVEL_STEPS: Readonly<Record<ReliabilityLevel, number>> = {
	new: 1,
	building: 2,
	reliable: 3
};
