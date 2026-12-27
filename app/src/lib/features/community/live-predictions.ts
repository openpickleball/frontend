import type { ChartColumn, ChartRow, ChartState, ChartUnlockProps } from '#lib/ui/chart/index.js';
import {
	MATCH_CHART_MISSING,
	countLabel,
	countWords,
	dateText,
	toRoundedCount,
	type CountRow
} from './match-charts.js';
import { between, percentText, predictionSummary } from './predictions.js';
import type {
	LiveChart,
	LiveGroup,
	LivePredictions,
	PredictionResultsOut,
	RatedGroup
} from './types.js';

/**
 * The words, rows and tables for "Predictions in OPEN's matches" (frontend#803, backend ADR 0164).
 * Every value is printed as sent. Nothing here adds counts up or works out a rate, not even one that
 * the API leaves out: the result would be wrong, and could give away what the rounding hides. The
 * copy takes no side on whether a result is good, and `copy.test.ts` bans the words that would.
 */

export const LIVE_TITLE = "Predictions in OPEN's matches";
export const LIVE_INTRO =
	"These are matches recorded in OPEN, not the published test above. The engine settings differ, so don't compare the two.";
export const LIVE_SPARSE = "There aren't enough predicted matches for this chart yet.";
export const METHOD_TITLE = 'How this chart is made';

/** The label and what it means. These numbers are no ratings, so a pilot rating's words don't fit. */
export const LIVE_LABEL = 'Pilot results';
export const LIVE_LABEL_TEXT =
	"These numbers show how chances worked out from pilot ratings turned out in matches recorded in OPEN. They aren't ratings, and they may change as we refine the system.";

export const TURNOUT_TITLE = 'How often predictions came true';
export const TURNOUT_CAPTION =
	"Chance the engine gave and how often teams won in OPEN's matches, lowest chance first";
export const UPSETS_TITLE = 'How often the underdog wins';
export const UPSETS_CAPTION =
	"How often the underdog won in OPEN's matches, by the chance the engine gave it, lowest chance first";
export const UNDERDOG = 'The underdog is the team the engine gave the lower chance to win.';

type LiveChartOut = NonNullable<PredictionResultsOut['live_predictions']>;

/** Throws unless a group has both rates and a floor, or neither: a small one is never zero. */
function toLiveGroup(dto: LiveChartOut['groups'][number]): LiveGroup {
	const matches = toRoundedCount(dto.matches);
	const small = matches.atLeast === null;
	if ((dto.predicted_chance === null) !== small || (dto.win_rate === null) !== small) {
		throw new Error('A group needs both of its rates, or too few matches for either.');
	}
	return {
		chanceFrom: dto.chance_from,
		chanceTo: dto.chance_to,
		predictedChance: dto.predicted_chance,
		winRate: dto.win_rate,
		matches
	};
}

function toLiveChart(dto: LiveChartOut | null | undefined): LiveChart | null {
	if (!dto) return null;
	const sparse = dto.status === 'sparse';
	// A published chart with no groups has nothing to show, like one with no release.
	if (!sparse && dto.groups.length === 0) return null;
	return {
		sparse,
		releasedOn: dto.released_on,
		demonstration: dto.demonstration,
		engineVersion: dto.engine_version,
		progress: dto.progress && {
			soFar: toRoundedCount(dto.progress.so_far),
			minimum: dto.progress.minimum
		},
		matches: dto.matches && toRoundedCount(dto.matches),
		method: dto.method,
		groups: dto.groups.map(toLiveGroup)
	};
}

/** Both charts. A backend from before backend#735 sends neither, which reads as null. */
export function toLivePredictions(dto: PredictionResultsOut): LivePredictions {
	return { live: toLiveChart(dto.live_predictions), upsets: toLiveChart(dto.upset_rate) };
}

export function liveState(chart: LiveChart | null): ChartState {
	if (!chart) return 'empty';
	return chart.sparse ? 'sparse' : 'full';
}

/** What a missing or sparse chart says, with the progress as sent. */
export function liveUnlock(chart: LiveChart | null): ChartUnlockProps {
	if (!chart) return { text: MATCH_CHART_MISSING };
	if (!chart.progress) return { text: LIVE_SPARSE };
	const { soFar, minimum } = chart.progress;
	return {
		text: LIVE_SPARSE,
		unlock: `It needs ${minimum.toLocaleString('en-US')} predicted matches.`,
		progress: { atLeast: soFar.atLeast }
	};
}

/** How many matches a chart covers, when it was made and by which engine, as far as sent. */
export function liveNote(chart: LiveChart | null): string | undefined {
	if (!chart) return;
	const day = dateText(chart.releasedOn);
	if (!chart.matches) return `As of ${day}.`;
	const engine = chart.engineVersion === null ? '' : ` Rating engine ${chart.engineVersion}.`;
	return `Based on ${countWords(chart.matches)} matches, as of ${day}.${engine}`;
}

/** The groups that have rates, so a mark. */
export const ratedGroups = (groups: readonly LiveGroup[]): RatedGroup[] =>
	groups.filter(
		(group): group is RatedGroup => group.predictedChance !== null && group.winRate !== null
	);

/** "Fewer than 20", in the words of the first small group, or undefined when there is none. */
const smallWords = (groups: readonly LiveGroup[]) => {
	const small = groups.find((group) => group.winRate === null);
	return small && countWords(small.matches);
};

/** Why some groups have no dot. Undefined when every group has one. */
export function hiddenDots(groups: readonly LiveGroup[]): string | undefined {
	const words = smallWords(groups);
	if (!words) return;
	const count = groups.length - ratedGroups(groups).length;
	return count === 1
		? `1 of ${groups.length} groups has ${words} matches, so it has no dot.`
		: `${count} of ${groups.length} groups have ${words} matches, so they have no dot.`;
}

/** What the words beside a missing bar are. Undefined when every group has a rate. */
export function hiddenBars(groups: readonly LiveGroup[]): string | undefined {
	const small = groups.find((group) => group.winRate === null);
	return (
		small && `"${countLabel(small.matches)}" is a number of matches, too few to show a percentage.`
	);
}

/** Every group is too small for a rate. */
const allSmall = (groups: readonly LiveGroup[]) => `Every group has ${smallWords(groups)} matches.`;

export function liveSummary(groups: readonly LiveGroup[]): string {
	const rated = ratedGroups(groups);
	return rated.length === 0 ? allSmall(groups) : predictionSummary(rated);
}

/** The lowest and the highest group with a rate. The API sends no rate over all of them. */
export function upsetSummary(groups: readonly LiveGroup[]): string {
	const rated = ratedGroups(groups);
	const [low] = rated;
	const high = rated.at(-1);
	if (!low || !high) return allSmall(groups);
	const chance = (group: RatedGroup) => between(group.chanceFrom, group.chanceTo);
	const first = `The underdog won ${percentText(low.winRate)} of matches when its chance was ${chance(low)}`;
	if (low === high) return `${first}.`;
	return `${first}, and ${percentText(high.winRate)} when it was ${chance(high)}.`;
}

/** A bar per group. One with no rate has the count's words and no bar. */
export function upsetBars(groups: readonly LiveGroup[]): CountRow[] {
	return groups.map((group) => ({
		key: String(group.chanceFrom),
		label: between(group.chanceFrom, group.chanceTo),
		text: group.winRate === null ? countLabel(group.matches) : percentText(group.winRate),
		value: group.winRate,
		current: false
	}));
}

const columns = (rate: string): readonly ChartColumn[] => [
	{ key: 'chance', label: 'Chance given' },
	{ key: 'average', label: 'Average chance', align: 'end' },
	{ key: 'rate', label: rate, align: 'end' },
	{ key: 'matches', label: 'Matches', align: 'end' }
];
export const LIVE_COLUMNS = columns('Won');
export const UPSET_COLUMNS = columns('Upsets');

const rateText = (rate: number | null) => (rate === null ? 'Not shown' : percentText(rate));

/** One row per group, in the order sent. */
export function liveRows(groups: readonly LiveGroup[]): ChartRow[] {
	return groups.map((group) => ({
		key: String(group.chanceFrom),
		cells: [
			between(group.chanceFrom, group.chanceTo),
			rateText(group.predictedChance),
			rateText(group.winRate),
			countLabel(group.matches)
		]
	}));
}
