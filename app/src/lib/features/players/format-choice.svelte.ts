import { FORMAT_ORDER, MAIN_FORMATS } from './ratings.js';
import { chartFormats, defaultChartFormat, mainFormatChanges } from './rating-history-chart.js';
import type { FormatStats, RatingChange, RatingFormat } from './types.js';

/**
 * One format choice that Stats and the Rating history chart share, so one switcher shows both for
 * the same format (frontend#398). The options are the formats with stats or a plotted change, in
 * `FORMAT_ORDER`, and with `breakdown` off only Singles and Doubles. It opens on the format the
 * chart would open on (Decision 18 in plans/rating-stats/plan.md), else the first option, and keeps
 * the player's pick while that format is still an option. It reads what the parts loaded and
 * works no figure out.
 */
export class FormatChoice {
	/** The player's pick, or null before they pick one. */
	chosen = $state<RatingFormat | null>(null);

	#stats: () => readonly FormatStats[] | null;
	#changes: () => readonly RatingChange[];
	#breakdown: boolean;

	/**
	 * `stats` gives the stats the Stats section shows, or null while it shows none (loading, a
	 * failure or a 404). `changes` gives the chart's whole history.
	 */
	constructor(
		stats: () => readonly FormatStats[] | null,
		changes: () => readonly RatingChange[],
		{ breakdown = true }: { breakdown?: boolean } = {}
	) {
		this.#stats = stats;
		this.#changes = changes;
		this.#breakdown = breakdown;
	}

	#allowed(): readonly RatingFormat[] {
		return this.#breakdown ? FORMAT_ORDER : MAIN_FORMATS;
	}

	/** The stats the Stats section shows, in the allowed formats only. */
	#statsFormats(): RatingFormat[] {
		const allowed = this.#allowed();
		return (this.#stats() ?? [])
			.map((entry) => entry.format)
			.filter((format) => allowed.includes(format));
	}

	#changesShown(): RatingChange[] {
		const all = [...this.#changes()];
		return this.#breakdown ? all : mainFormatChanges(all);
	}

	/** The formats to pick from, in the one shared order. */
	get options(): RatingFormat[] {
		const have = [...this.#statsFormats(), ...chartFormats(this.#changesShown())];
		return this.#allowed().filter((format) => have.includes(format));
	}

	/** The format both parts show, or null when there is none. */
	get format(): RatingFormat | null {
		const options = this.options;
		if (this.chosen !== null && options.includes(this.chosen)) return this.chosen;
		const opening = defaultChartFormat(this.#changesShown());
		return opening !== null && options.includes(opening) ? opening : (options[0] ?? null);
	}

	/**
	 * Which part carries the switcher: the one that shows first. Stats does when it shows at least
	 * one format. Otherwise (stats loading, failed, hidden by a 404 or with no counted match) the
	 * chart does.
	 */
	get switcherIn(): 'stats' | 'chart' {
		return this.#statsFormats().length > 0 ? 'stats' : 'chart';
	}
}
