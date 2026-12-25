/**
 * The words and numbers of "How you play" on your own Insights page (frontend#788): your close
 * games, comebacks, deciding games and share of points, in the picked format. The backend says how
 * much there is to show (`state` and `needed`) and nothing here compares a count with a minimum.
 * The shares are of the player's own games, matches and points as sent. They are not ratings.
 */
import type { MatchFormat } from '#lib/domain/index.js';
import {
	valueAxis,
	type ChartColumn,
	type ChartRow,
	type ChartUnlockProps,
	type ValueAxis
} from '#lib/ui/chart/index.js';
import { FORMAT_LABELS, formatMatchesPlayed, formatPlayedOn } from './ratings.js';
import { formatPercentage } from './stats.js';
import type { Comebacks, InsightsMatch, WonAndLost } from './types.js';

export const HOW_YOU_PLAY_TITLE = 'How you play';
export const HOW_YOU_PLAY_NOTE = 'Pending, disputed, voided and on hold matches are left out.';

/** What the section says with no match in the format. */
export function noMatches(format: MatchFormat): ChartUnlockProps {
	return {
		text: `You have no ${FORMAT_LABELS[format]} matches that count yet.`,
		unlock: 'This section starts with your first one.'
	};
}

/** The percentage a share stands for, without floating point noise, so 23 of 80 is 28.75. */
export const percent = (share: number) => Number((share * 100).toPrecision(12));

/** "64.3%" for a share from 0 to 1, as "Points won" in Stats has it. */
export const shareText = (share: number) => formatPercentage(percent(share));

// Close games

export const CLOSE_GAMES_TITLE = 'Close games';
export const CLOSE_GAMES_NOTE = 'A close game is won by 1 or 2 points.';
export const CLOSE_GAMES_COLUMNS: readonly ChartColumn[] = [
	{ key: 'result', label: 'Result' },
	{ key: 'games', label: 'Games', align: 'end' }
];

export const closeGamesCaption = (format: MatchFormat) =>
	`Close games in your ${FORMAT_LABELS[format]} matches`;

const closeGames = (count: number) => `${count} close ${count === 1 ? 'game' : 'games'}`;

/** " (64.3%)" after a count, or nothing without a share. */
const shareAfter = (share: number | null) => (share === null ? '' : ` (${shareText(share)})`);

export const closeGamesSummary = ({ won, lost, share }: WonAndLost) =>
	`You won ${won} of ${closeGames(won + lost)}${shareAfter(share)}.`;

export function closeGamesUnlock(
	{ state, needed, won, lost }: WonAndLost,
	format: MatchFormat
): ChartUnlockProps {
	if (state === 'empty') {
		return {
			text: `You have no close ${FORMAT_LABELS[format]} games yet.`,
			unlock: `Your record shows here after ${closeGames(needed)}.`
		};
	}
	return {
		text: `You have played ${closeGames(won + lost)} and won ${won === 0 ? 'none' : won}.`,
		unlock: `Play ${needed} more to see your record here.`
	};
}

export const closeGamesRows = ({ won, lost }: WonAndLost): ChartRow[] => [
	{ key: 'won', cells: ['Won', String(won)] },
	{ key: 'lost', cells: ['Lost', String(lost)] }
];

// Comebacks (frontend#918)

export const COMEBACKS_TITLE = 'Comebacks';
export const COMEBACKS_NOTE =
	"A comeback is a best of 3 or best of 5 match you won after losing game 1. Best of 1 matches don't count here.";
export const COMEBACKS_COLUMNS: readonly ChartColumn[] = [
	{ key: 'result', label: 'Result' },
	{ key: 'matches', label: 'Matches', align: 'end' }
];

export const comebacksCaption = (format: MatchFormat) =>
	`${FORMAT_LABELS[format]} matches where you lost game 1`;

/** "4 of 5 matches where you lost game 1", for the summary and the plain count. */
const wonAfterLosing = ({ won, matchesCount }: Comebacks) =>
	`${won} of ${matchesCount} ${matchesCount === 1 ? 'match' : 'matches'} where you lost game 1`;

export const comebacksSummary = (part: Comebacks) =>
	`You won ${wonAfterLosing(part)}${shareAfter(part.share)}.`;

export function comebacksUnlock(part: Comebacks, format: MatchFormat): ChartUnlockProps {
	if (part.state === 'empty') {
		return {
			text: `So far, you have no best of 3 or best of 5 ${FORMAT_LABELS[format]} matches where you lost game 1.`,
			unlock: `Your record shows here after ${part.needed} of them.`
		};
	}
	return {
		text: `You have won ${wonAfterLosing(part)}.`,
		unlock: `Your record shows here after ${part.needed} more.`
	};
}

/** Won, then all of them. The rest are not all lost, so no row says so. */
export const comebacksRows = ({ won, matchesCount }: Comebacks): ChartRow[] => [
	{ key: 'won', cells: ['Won', String(won)] },
	{ key: 'all', cells: ['In all', String(matchesCount)] }
];

// Deciding games (frontend#918)

export const DECIDING_GAMES_TITLE = 'Deciding games';
export const DECIDING_GAMES_NOTE =
	"A deciding game is game 3 in a best of 3, or game 5 in a best of 5, when the games were level before it. Best of 1 matches don't have one.";
export const DECIDING_GAMES_COLUMNS = CLOSE_GAMES_COLUMNS;

export const decidingGamesCaption = (format: MatchFormat) =>
	`Deciding games in your ${FORMAT_LABELS[format]} matches`;

const decidingGames = (count: number) => `${count} deciding ${count === 1 ? 'game' : 'games'}`;

export const decidingGamesSummary = ({ won, lost, share }: WonAndLost) =>
	`You won ${won} of ${decidingGames(won + lost)}${shareAfter(share)}.`;

export function decidingGamesUnlock(
	{ state, needed, won, lost }: WonAndLost,
	format: MatchFormat
): ChartUnlockProps {
	if (state === 'empty') {
		return {
			text: `You have no deciding ${FORMAT_LABELS[format]} games yet.`,
			unlock: `Your record shows here after ${decidingGames(needed)}.`
		};
	}
	return {
		text: `You have played ${decidingGames(won + lost)} and won ${won === 0 ? 'none' : won}.`,
		unlock: `Your record shows here after ${needed} more.`
	};
}

export const decidingGamesRows = closeGamesRows;

// Points won

export const POINTS_TITLE = 'Points won';
export const POINTS_COLUMNS: readonly ChartColumn[] = [
	{ key: 'date', label: 'Date' },
	{ key: 'points', label: 'Points', align: 'end' },
	{ key: 'share', label: 'Share', align: 'end' },
	{ key: 'recent', label: 'Last 5 matches', align: 'end' }
];

/** The line covers a match and the ones before it, this many in all. */
const RECENT_MATCHES = 5;
/** The most matches drawn, so the dots never crowd on a narrow phone. */
export const MOST_DRAWN = 30;

export const pointsCaption = (format: MatchFormat) =>
	`Your share of points in each ${FORMAT_LABELS[format]} match, newest first`;

export const pointsSummary = (share: number, format: MatchFormat) =>
	`You won ${shareText(share)} of the points in your ${FORMAT_LABELS[format]} matches.`;

/** What a part with no chart says: too few matches, or enough with no point played. */
export function pointsUnlock(
	{ state, needed, won, lost }: WonAndLost,
	played: number,
	format: MatchFormat
): ChartUnlockProps {
	const label = FORMAT_LABELS[format];
	if (state === 'ready') return { text: `Your ${label} matches have no points recorded.` };
	const count = `${played} ${label} ${played === 1 ? 'match' : 'matches'}`;
	return {
		text:
			won + lost === 0
				? `You have played ${count} with no points recorded.`
				: `You have won ${won} of ${won + lost} points in ${count}.`,
		unlock: `Play ${needed} more ${needed === 1 ? 'match' : 'matches'} to see your trend.`
	};
}

/** One drawn match. */
export type TrendPoint = InsightsMatch & {
	/** Your share of the match's points, from 0 to 1. */
	share: number;
	/** Your share of all points over this match and the ones before it, `over` in all. */
	recent: number;
	/** How many matches `recent` covers: 5, or fewer at the start. */
	over: number;
};

export type PointsTrend = {
	/** The matches drawn, oldest first. */
	points: TrendPoint[];
	/** There are older matches, which are not drawn. */
	more: boolean;
};

function shareOf(matches: readonly InsightsMatch[]): number {
	const won = matches.reduce((sum, match) => sum + match.pointsWon, 0);
	const lost = matches.reduce((sum, match) => sum + match.pointsLost, 0);
	return won / (won + lost);
}

/** The latest matches, in the order sent. One with no point played has no share, so it is left out. */
export function pointsTrend(matches: readonly InsightsMatch[]): PointsTrend {
	const played = matches.filter((match) => match.pointsWon + match.pointsLost > 0);
	const points = played.map((match, index) => {
		const recent = played.slice(Math.max(0, index + 1 - RECENT_MATCHES), index + 1);
		return { ...match, share: shareOf([match]), recent: shareOf(recent), over: recent.length };
	});
	return { points: points.slice(-MOST_DRAWN), more: points.length > MOST_DRAWN };
}

/** What the dots and the line are, under the chart. */
export function trendNote({ points, more }: PointsTrend): string {
	const latest = more ? `The chart shows your latest ${MOST_DRAWN} matches. ` : '';
	const start = points.length > 0 && points[0].over < RECENT_MATCHES;
	return `${latest}Each dot is one match. The line is your share over ${RECENT_MATCHES} matches in a row${start ? ', or fewer at the start' : ''}.`;
}

/** "33 to 30", your points first. */
export const pointsText = ({ pointsWon, pointsLost }: InsightsMatch) =>
	`${pointsWon} to ${pointsLost}`;

/** What the line covers at a match: "the last 5 matches", or "3 matches" at the start. */
export const coversText = ({ over }: TrendPoint) =>
	over < RECENT_MATCHES ? formatMatchesPlayed(over) : `the last ${over} matches`;

/** The name of a dot, which links to its match. */
export const trendName = (point: TrendPoint) =>
	`${formatPlayedOn(point.playedOn)}: ${shareText(point.share)} of points, ${pointsText(point)}, ${shareText(point.recent)} over ${coversText(point)}`;

export const pointsRows = ({ points }: PointsTrend): ChartRow[] =>
	points.toReversed().map((point) => ({
		key: point.code,
		cells: [
			formatPlayedOn(point.playedOn),
			pointsText(point),
			shareText(point.share),
			shareText(point.recent)
		]
	}));

/** The value axis in whole percents, which always holds a line at 50. */
export const trendAxis = ({ points }: PointsTrend): ValueAxis =>
	valueAxis(
		[50, ...points.flatMap((point) => [percent(point.share), percent(point.recent)])],
		[5, 10, 25]
	);
