/**
 * The words and numbers of "Results against your rating" on your own Insights page (frontend#798):
 * how many of a match's points your team won, against what the ratings predicted. Every
 * difference, and the average, is the backend's, only rounded and written as points in every 100.
 * A share is of points, not a chance to win.
 */
import type { MatchFormat } from '#lib/domain/index.js';
import {
	valueAxis,
	type ChartColumn,
	type ChartRow,
	type ChartState,
	type ChartUnlockProps,
	type ValueAxis
} from '#lib/ui/chart/index.js';
import { MOST_DRAWN, percent, shareText } from './how-you-play.js';
import { FORMAT_LABELS, formatPlayedOn } from './ratings.js';
import type { Performance, PerformanceMatch } from './types.js';

export const RESULTS_TITLE = 'Results against your rating';
export const RESULTS_COLUMNS: readonly ChartColumn[] = [
	{ key: 'date', label: 'Date' },
	{ key: 'predicted', label: 'Predicted', align: 'end' },
	{ key: 'actual', label: 'Actual', align: 'end' },
	{ key: 'difference', label: 'Difference', align: 'end' }
];

/** Steps of the value axis, in points in every 100. */
const AXIS_STEPS = [1, 2, 5, 10, 25, 50];

export const resultsCaption = (format: MatchFormat) =>
	`Your ${FORMAT_LABELS[format]} results against what the ratings predicted, newest first`;

/** "3 Doubles matches". */
const formatMatches = (count: number, format: MatchFormat) =>
	`${count} ${FORMAT_LABELS[format]} ${count === 1 ? 'match' : 'matches'}`;

/** What the chart shows, for a screen reader. */
export const resultsFigureCaption = (drawn: number, format: MatchFormat) =>
	`${formatMatches(drawn, format)} against what the ratings predicted, oldest first.`;

/** A difference without its sign, "5.8", and whether it rounds to nothing. */
function rounded(difference: number) {
	const size = Math.abs(percent(difference)).toFixed(1);
	return { size, level: Number(size) === 0 };
}

/** Points in every 100, signed: "+5.8", "−3.1" (a real minus sign) or "0.0". */
export function differenceText(difference: number): string {
	const { size, level } = rounded(difference);
	return level ? size : signed(size, difference);
}

const signed = (size: string | number, value: number) => `${value > 0 ? '+' : '−'}${size}`;

/** A label of the value axis: "+5", "0" or "−5". */
export const axisLabel = (value: number) => (value === 0 ? '0' : signed(Math.abs(value), value));

/** Full once the backend sends an average. Without a match to draw there is no chart. */
export function resultsState({ averageDifference, matches }: Performance): ChartState {
	if (matches.length === 0) return 'empty';
	return averageDifference === null ? 'sparse' : 'full';
}

/** "3.2 more points in every 100 than". */
function moreOrFewer(difference: number, size: string) {
	return `${size} ${difference > 0 ? 'more' : 'fewer'} points in every 100 than`;
}

export function resultsSummary(
	{ averageDifference, matchesCompared }: Performance,
	format: MatchFormat
): string {
	const average = averageDifference ?? 0;
	const { size, level } = rounded(average);
	const won = level ? 'about as many points as' : moreOrFewer(average, size);
	return `On average, your team won ${won} the ratings predicted, over ${formatMatches(matchesCompared, format)} in the last year.`;
}

/** What shows under the backend's minimum. No text says why a match can't be compared. */
export function resultsUnlock(
	{ matchesCompared, matchesLeftOut, minimum, needed }: Performance,
	format: MatchFormat
): ChartUnlockProps {
	const matches = `${FORMAT_LABELS[format]} matches`;
	if (matchesCompared > 0) {
		return {
			text: `We've compared ${matchesCompared} of your ${matches} from the last year.`,
			unlock: `Your average shows here after ${needed} more.`
		};
	}
	return {
		text:
			matchesLeftOut > 0
				? `None of your ${matches} from the last year can be compared with a prediction right now.`
				: `You have no ${matches} that count in the last year.`,
		unlock: `Your average shows here after ${minimum} ${minimum === 1 ? 'match' : 'matches'} we can compare.`
	};
}

/** The matches drawn and listed, oldest first: the latest ones, so the dots never crowd. */
export const latestMatches = ({ matches }: Performance): PerformanceMatch[] =>
	matches.slice(-MOST_DRAWN);

/** What the dots are, under the chart. */
export function resultsNote({ matches, matchesCompared, matchesLeftOut }: Performance): string {
	return [
		matches.length > MOST_DRAWN &&
			`The chart shows your latest ${MOST_DRAWN} matches. The average covers all ${matchesCompared}.`,
		'Each dot is one match. Above the line, your team won more of the points than the ratings predicted. Below it, fewer. These values can change when ratings are recalculated.',
		matchesLeftOut === 1 && "1 more match that counts isn't compared.",
		matchesLeftOut > 1 && `${matchesLeftOut} more matches that count aren't compared.`
	]
		.filter(Boolean)
		.join(' ');
}

/** "58.1% actual, 52.3% predicted". */
export const sharesText = ({ actualShare, expectedShare }: PerformanceMatch) =>
	`${shareText(actualShare)} actual, ${shareText(expectedShare)} predicted`;

/** The name of a dot, which links to its match. */
export function resultName(match: PerformanceMatch): string {
	const { size, level } = rounded(match.difference);
	const result = level ? 'as predicted' : `${moreOrFewer(match.difference, size)} predicted`;
	return `${formatPlayedOn(match.playedOn)}: ${result}, ${sharesText(match)}`;
}

/** The table of the matches drawn, newest first. */
export const resultsRows = (matches: readonly PerformanceMatch[]): ChartRow[] =>
	matches.toReversed().map((match) => ({
		key: match.code,
		cells: [
			formatPlayedOn(match.playedOn),
			shareText(match.expectedShare),
			shareText(match.actualShare),
			differenceText(match.difference)
		]
	}));

/** The value axis in points in every 100, which always holds the line at 0. */
export const resultsAxis = (matches: readonly PerformanceMatch[]): ValueAxis =>
	valueAxis([0, ...matches.map((match) => percent(match.difference))], AXIS_STEPS);
