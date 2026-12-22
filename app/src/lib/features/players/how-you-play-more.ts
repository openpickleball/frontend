/**
 * The words and numbers of the last three groups of "How you play" (frontend#789): your runs of
 * wins and losses, how many different players you play with, and your points in Doubles beside
 * Singles. Every figure is as sent. `how-you-play.ts` has the groups before them.
 */
import type { MatchFormat } from '#lib/domain/index.js';
import type { ChartColumn, ChartRow, ChartUnlockProps } from '#lib/ui/chart/index.js';
import { FORMAT_LABELS, formatPlayedOn } from './ratings.js';
import { formatPercentage } from './stats.js';
import type { FormatStats, InsightsMatch, MatchResult, Streaks, Variety } from './types.js';

/** "1 partner", "2 partners", "no partners". */
const counted = (count: number, one: string, many = `${one}s`) =>
	`${count === 0 ? 'no' : count} ${count === 1 ? one : many}`;

/** "9 Doubles matches", "1 more match". */
const matchCount = (count: number, before = '') =>
	counted(count, `${before}match`, `${before}matches`);

// Streaks

export const STREAKS_TITLE = 'Streaks';
export const STREAKS_COLUMNS: readonly ChartColumn[] = [
	{ key: 'date', label: 'Date' },
	{ key: 'result', label: 'Result' }
];

/** Each result's word, and the letter in its mark. */
export const RESULTS: Readonly<Record<MatchResult, { word: string; letter: string }>> = {
	win: { word: 'Won', letter: 'W' },
	loss: { word: 'Lost', letter: 'L' },
	neither: { word: 'No winner', letter: '-' }
};

/** As many marks as fit on one line of a 320px phone. */
const MOST_MARKS = 10;

export const latestMatches = (matches: readonly InsightsMatch[]) => matches.slice(-MOST_MARKS);

const hasOlder = (matches: readonly InsightsMatch[]) => matches.length > MOST_MARKS;

export function streaksSummary(
	{ bestWin, currentResult, currentLength }: Streaks,
	format: MatchFormat
): string {
	if (bestWin === 0) return `You have no ${FORMAT_LABELS[format]} wins yet.`;
	const best = `Your best run is ${counted(bestWin, 'win')}${bestWin === 1 ? '' : ' in a row'}`;
	if (currentResult !== 'win' && currentResult !== 'loss') return `${best}.`;
	const latest = counted(currentLength, currentResult, currentResult === 'win' ? 'wins' : 'losses');
	return `${best}, and your latest run is ${latest}.`;
}

export const streaksUnlock = (
	{ needed }: Streaks,
	played: number,
	format: MatchFormat
): ChartUnlockProps => ({
	text: `You have played ${matchCount(played, `${FORMAT_LABELS[format]} `)}.`,
	unlock: `Play ${matchCount(needed, 'more ')} to see your best run.`
});

/** What the marks are, under them. */
export function latestNote({ bestWin }: Streaks, matches: readonly InsightsMatch[]): string {
	if (!hasOlder(matches)) return 'Your matches, oldest first.';
	const older = bestWin > 0 ? ' Your best run can be older.' : '';
	return `Your latest ${MOST_MARKS} matches, oldest first.${older}`;
}

export const streaksCaption = (matches: readonly InsightsMatch[], format: MatchFormat) =>
	`Your ${hasOlder(matches) ? `latest ${MOST_MARKS} ` : ''}${FORMAT_LABELS[format]} matches, newest first`;

/** The name of a mark, which links to its match. */
export const markName = ({ playedOn, result }: InsightsMatch) =>
	`${formatPlayedOn(playedOn)}: ${RESULTS[result].word}`;

export const streaksRows = (matches: readonly InsightsMatch[]): ChartRow[] =>
	latestMatches(matches)
		.toReversed()
		.map(({ code, playedOn, result }) => ({
			key: code,
			cells: [formatPlayedOn(playedOn), RESULTS[result].word]
		}));

// Variety of play

export const VARIETY_TITLE = 'Variety of play';

/** Each figure's name and number. Singles has no partners, which is not the same as 0. */
export const varietyFigures = ({ partners, opponents }: Variety): [string, string][] => [
	...(partners === null ? [] : [['Partners', String(partners)] as [string, string]]),
	['Opponents', String(opponents)]
];

export function varietyUnlock({ partners, opponents, needed }: Variety): ChartUnlockProps {
	const withPartners = partners === null ? '' : `with ${counted(partners, 'partner')} and `;
	return {
		text: `You have played ${withPartners}against ${counted(opponents, 'opponent')}.`,
		unlock: `Play ${matchCount(needed, 'more ')} to see your totals here.`
	};
}

/** What `RATING_TERMS.raises` says. No number: reliability counts only recent players, unlike these. */
export const varietyNote = ({ partners }: Variety) =>
	`Playing ${partners === null ? '' : 'with and '}against different people helps raise your reliability.`;

// Doubles and singles

export const SPLIT_TITLE = 'Doubles and singles';
export const SPLIT_CAPTION = 'Your points won in Doubles and Singles';
export const SPLIT_FAILED = "Your stats didn't load. Try again under Stats.";
export const SPLIT_COLUMNS: readonly ChartColumn[] = [
	{ key: 'format', label: 'Format' },
	{ key: 'played', label: 'Played', align: 'end' },
	{ key: 'won', label: 'Won', align: 'end' },
	{ key: 'lost', label: 'Lost', align: 'end' },
	{ key: 'points', label: 'Points won', align: 'end' }
];

/**
 * The matches it takes in each format, from the backend's Insights plan. The only minimum the app
 * has in "How you play": Stats sends none, and the other groups follow the backend's `state`.
 */
const SPLIT_MINIMUM = 3;

/** One format of the two, with what the page's own Stats read says about it. */
export type SplitSide = {
	format: MatchFormat;
	label: string;
	played: number;
	won: number;
	lost: number;
	/** 0 to 100. Null with no point recorded. */
	points: number | null;
};

/** Doubles, then Singles. A format with no counted match is not sent. */
export const splitOf = (formats: readonly FormatStats[]): SplitSide[] =>
	(['doubles', 'singles'] as const).map((format) => {
		const sent = formats.find((entry) => entry.format === format);
		return {
			format,
			label: FORMAT_LABELS[format],
			played: sent?.matchesPlayed ?? 0,
			won: sent?.wins ?? 0,
			lost: sent?.losses ?? 0,
			points: sent?.pointsWonPercentage ?? null
		};
	});

const pointsText = ({ points }: SplitSide) => (points === null ? '' : formatPercentage(points));

/** The name and the percentage over a bar. */
export const splitLabel = (side: SplitSide) => `${side.label} ${pointsText(side)}`;

/** What the group says instead of a chart, or null when the two can be compared. */
export function splitUnlock(split: readonly SplitSide[]): ChartUnlockProps | null {
	const short = split.filter((side) => side.played < SPLIT_MINIMUM);
	if (short.length > 0) {
		const played = split.map((side) => matchCount(side.played, `${side.label} `));
		const more = short.map((side) =>
			matchCount(SPLIT_MINIMUM - side.played, `more ${side.label} `)
		);
		return {
			text: `You have played ${played.join(' and ')}.`,
			unlock: `Play ${more.join(' and ')} to compare them.`
		};
	}
	const none = split.filter((side) => side.points === null);
	if (none.length === 0) return null;
	const which = none.length === 1 ? `${none[0].label} ` : '';
	return {
		text: `Your ${which}matches have no points recorded, so there is nothing to compare.`
	};
}

export const splitSummary = (split: readonly SplitSide[]) =>
	`You won ${split
		.map(
			(side, index) => `${pointsText(side)}${index === 0 ? ' of the points' : ''} in ${side.label}`
		)
		.join(' and ')}.`;

export const splitRows = (split: readonly SplitSide[]): ChartRow[] =>
	split.map((side) => ({
		key: side.format,
		cells: [side.label, String(side.played), String(side.won), String(side.lost), pointsText(side)]
	}));
