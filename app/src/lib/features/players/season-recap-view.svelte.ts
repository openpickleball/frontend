import { FirstReady, RecapView } from './recap-view.svelte.js';
import { fetchMySeasonRecap } from './services.js';
import type { SeasonRecap } from './types.js';

/** One year of your own matches. */
export class SeasonRecapView extends RecapView<number, SeasonRecap> {
	constructor(fetch: (year: number) => Promise<SeasonRecap> = fetchMySeasonRecap) {
		super(fetch);
	}
}

/** The season recap your own Insights links to: this year's, or else last year's. */
export class RecapOffer extends FirstReady<number> {
	constructor(fetch: (year: number) => Promise<SeasonRecap> = fetchMySeasonRecap) {
		super(fetch);
	}

	/** The year to link to. */
	get year(): number | null {
		return this.found;
	}
}
