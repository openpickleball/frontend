import { PILOT_OPEN } from '#lib/pilot.js';
import { DEMONSTRATION_LABEL, DEMONSTRATION_TEXT } from '#lib/ui/demonstration-badge/index.js';
import type { ChartColumn, ChartRow, ChartState } from '#lib/ui/chart/index.js';
import type { PredictionGroup, PredictionResults, PredictionResultsOut } from './types.js';

/**
 * The words and the table for "How our predictions turned out" (frontend#794), all from the values
 * as sent. The app counts groups and works out no rate, difference or score (hard rule 2). The copy
 * takes no side on whether the result is good, and `copy.test.ts` bans the words that would.
 */

export const PREDICTIONS_TITLE = 'How our predictions turned out';
export const PREDICTIONS_EMPTY = 'No prediction results to show yet.';
/** In place of the summary when every group is small. */
export const PREDICTIONS_SPARSE = 'Every group here is small, so these results say little.';
export const HOW_TO_READ =
	'A dot on the dashed line means teams won as often as the engine predicted, above it more often, and below it less often.';
export const LIMITS_TITLE = "What these results don't show";

/**
 * The section's label and what it means. These numbers are no ratings and their matches were not
 * recorded in OPEN, so the words for a pilot rating would be false here (frontend#911).
 */
export const PREDICTIONS_LABEL = PILOT_OPEN ? 'Test results' : DEMONSTRATION_LABEL;
export const PREDICTIONS_LABEL_TEXT = PILOT_OPEN
	? "These numbers show how the method behind pilot ratings did in a published test. They aren't ratings, and they may change as we refine the system."
	: DEMONSTRATION_TEXT;

export function toPredictionResults(dto: PredictionResultsOut): PredictionResults {
	return {
		demonstration: dto.demonstration,
		matchesCount: dto.matches_count,
		clubsCount: dto.clubs_count,
		format: dto.format,
		limits: dto.limits,
		reportUrl: dto.report_url,
		methodUrl: dto.method_url,
		smallGroupMatches: dto.small_group_matches,
		groups: dto.groups.map((group) => ({
			chanceFrom: group.chance_from,
			chanceTo: group.chance_to,
			predictedChance: group.predicted_chance,
			winRate: group.win_rate,
			winRateLow: group.win_rate_low,
			winRateHigh: group.win_rate_high,
			matchesCount: group.matches_count,
			small: group.small
		}))
	};
}

/** A fraction as a percentage with up to one decimal: "14.6%", "20%". */
export function percentText(fraction: number): string {
	return `${Math.round(fraction * 1000) / 10}%`;
}

const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;

export function predictionState(groups: readonly PredictionGroup[]): ChartState {
	if (groups.length === 0) return 'empty';
	return groups.every((group) => group.small) ? 'sparse' : 'full';
}

/**
 * "Teams won more often than predicted in 5 of 9 groups, less often in 3, and as often as predicted
 * in 1." It compares the two values sent with each group. A part with no group is left out.
 */
export function predictionSummary(groups: readonly PredictionGroup[]): string {
	const count = (test: (group: PredictionGroup) => boolean) => groups.filter(test).length;
	const parts = [
		{
			first: 'more often than predicted',
			later: 'more often',
			count: count((group) => group.winRate > group.predictedChance)
		},
		{
			first: 'less often than predicted',
			later: 'less often',
			count: count((group) => group.winRate < group.predictedChance)
		},
		{
			first: 'as often as predicted',
			later: 'as often as predicted',
			count: count((group) => group.winRate === group.predictedChance)
		}
	]
		.filter((part) => part.count > 0)
		.map((part, index) =>
			index === 0
				? `${part.first} in ${part.count} of ${plural(groups.length, 'group', 'groups')}`
				: `${part.later} in ${part.count}`
		);
	const list =
		parts.length > 2
			? `${parts.slice(0, -1).join(', ')}, and ${parts.at(-1)}`
			: parts.join(' and ');
	return `Teams won ${list}.`;
}

/** Where the numbers come from, always shown with them. */
export function predictionSource(
	results: Pick<PredictionResults, 'matchesCount' | 'clubsCount' | 'format'>
): string {
	const matches = plural(
		results.matchesCount,
		`${results.format} match`,
		`${results.format} matches`
	);
	return `Based on ${matches} at ${plural(results.clubsCount, 'club', 'clubs')}, from a published test. They are not matches recorded in OPEN.`;
}

/** What a dot, its line and a hollow dot are. The last only when a group is small. */
export function predictionNote(
	results: Pick<PredictionResults, 'groups' | 'smallGroupMatches'>
): string {
	const note =
		'Each dot is a group of matches where the engine gave one team a similar chance to win. The thin line is the 95% range for how often they won.';
	if (!results.groups.some((group) => group.small)) return note;
	return `${note} A hollow dot is a small group, with fewer than ${results.smallGroupMatches} matches, so it says little.`;
}

/** What the drawing is, for a screen reader. The values are in the table. */
export function predictionChartCaption(groups: readonly PredictionGroup[]): string {
	return `Chart of the average chance the engine gave against how often teams won, for ${plural(groups.length, 'group', 'groups')} of matches. The table under See the numbers has every value.`;
}

export const PREDICTIONS_TABLE_CAPTION =
	'Chance the engine gave and how often teams won, lowest chance first';

export const PREDICTION_COLUMNS: readonly ChartColumn[] = [
	{ key: 'chance', label: 'Chance given' },
	{ key: 'average', label: 'Average chance', align: 'end' },
	{ key: 'won', label: 'Won', align: 'end' },
	{ key: 'range', label: '95% range', align: 'end' },
	{ key: 'matches', label: 'Matches', align: 'end' }
];

const between = (low: number, high: number) => `${percentText(low)} to ${percentText(high)}`;

/** One row per group, in the order sent. */
export function predictionRows(groups: readonly PredictionGroup[]): ChartRow[] {
	return groups.map((group) => ({
		key: `${group.chanceFrom}-${group.chanceTo}`,
		cells: [
			between(group.chanceFrom, group.chanceTo),
			percentText(group.predictedChance),
			percentText(group.winRate),
			between(group.winRateLow, group.winRateHigh),
			group.small ? `${group.matchesCount} (small group)` : String(group.matchesCount)
		]
	}));
}
