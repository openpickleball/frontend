import type { MatchFormat } from '#lib/domain/index.js';
import { fetchMyInsights } from './fetch-my-insights.js';
import { OwnFormatView } from './own-format-view.svelte.js';
import type { InsightsSummary } from './types.js';

/**
 * Your own insights in the picked format, for "How you play" on your own Insights page
 * (frontend#788). The request names no player and always answers for the signed-in one.
 */
export class InsightsSummaryView extends OwnFormatView<InsightsSummary> {
	constructor(fetch: (format: MatchFormat) => Promise<InsightsSummary> = fetchMyInsights) {
		super((_player, format) => fetch(format));
	}

	/** Null unless `status` is `ready`. */
	get summary(): InsightsSummary | null {
		return this.answer;
	}
}
