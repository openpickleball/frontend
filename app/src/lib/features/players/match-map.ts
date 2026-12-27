/**
 * The words and places of "Match map" on your own Insights page (frontend#920): your matches by
 * the date played and the other team's rating, and your own rating as a line. Every rating and
 * count is the backend's, only rounded for display. No match is paired with a rating of your own.
 */
import type { MatchFormat } from '#lib/domain/index.js';
import type {
	ChartColumn,
	ChartKeyEntry,
	ChartRow,
	ChartShape,
	ChartState,
	ChartTone,
	ChartUnlockProps
} from '#lib/ui/chart/index.js';
import { RESULTS } from './how-you-play-more.js';
import { chartSeries } from './rating-history-chart.js';
import { FORMAT_LABELS, formatPlayedOn, formatRating } from './ratings.js';
import type { MappedMatch, MatchMap, MatchResult, RatingChange } from './types.js';

export const MAP_TITLE = 'Match map';

/** How a result is drawn: by shape first, and never in green or red. */
export const MARKS: Readonly<
	Record<MatchResult, { shape: ChartShape; tone: ChartTone; hollow: boolean }>
> = {
	win: { shape: 'dot', tone: 'neutral', hollow: false },
	loss: { shape: 'square', tone: 'subtle', hollow: true },
	neither: { shape: 'dash', tone: 'subtle', hollow: false }
};

/** What the other side is called: a team, or in Singles a player. */
const side = (format: MatchFormat) => (format === 'singles' ? 'player' : 'team');

/** "other team's rating". */
export const otherRating = (format: MatchFormat) => `other ${side(format)}'s rating`;

/** "3 Doubles matches". */
const formatMatches = (count: number, format: MatchFormat) =>
	`${count} ${FORMAT_LABELS[format]} ${count === 1 ? 'match' : 'matches'}`;

/** The API's word for enough is `ready`. */
export const mapState = ({ state }: MatchMap): ChartState => (state === 'ready' ? 'full' : state);

/** The matches drawn, and the lowest and the highest rating among them. */
export function mapSummary({ format, matches }: MatchMap): string {
	const ratings = matches.map((match) => match.opponentRating);
	const low = formatRating(Math.min(...ratings));
	const high = formatRating(Math.max(...ratings));
	const rated = low === high ? low : `${low} to ${high}`;
	return `${formatMatches(matches.length, format)}, against ${side(format)}s rated ${rated}.`;
}

/** What the chart shows, for a screen reader. */
export const mapFigureCaption = ({ format, matches }: MatchMap, line: boolean) =>
	`${formatMatches(matches.length, format)} by date and the ${otherRating(format)}, oldest first${
		line ? ', with your own rating as a line' : ''
	}.`;

/** The name of a mark, which links to its match. */
export const markName = ({ playedOn, result, opponentRating }: MappedMatch, format: MatchFormat) =>
	`${formatPlayedOn(playedOn)}: ${RESULTS[result].word}, other ${side(format)} rated ${formatRating(opponentRating)}`;

/** One entry of the key: a result's mark, or the line. */
export type MapKeyEntry = ChartKeyEntry & { readonly result: MatchResult | null };

/** What the marks and the line are. Only what is drawn, and always both Won and Lost. */
export function mapKey(matches: readonly MappedMatch[], line: boolean): MapKeyEntry[] {
	const results: MatchResult[] = ['win', 'loss'];
	if (matches.some((match) => match.result === 'neither')) results.push('neither');
	const entries: MapKeyEntry[] = results.map((result) => ({ label: RESULTS[result].word, result }));
	return line ? [...entries, { label: 'Your rating', result: null }] : entries;
}

export const mapCaption = (format: MatchFormat) =>
	`Your ${FORMAT_LABELS[format]} matches by the ${otherRating(format)}, newest first`;

export const mapColumns = (format: MatchFormat): ChartColumn[] => [
	{ key: 'date', label: 'Date' },
	{ key: 'result', label: 'Result' },
	{ key: 'rating', label: `O${otherRating(format).slice(1)}`, align: 'end' }
];

/** The table of the matches drawn, newest first. */
export const mapRows = (matches: readonly MappedMatch[]): ChartRow[] =>
	matches.toReversed().map(({ code, playedOn, result, opponentRating }) => ({
		key: code,
		cells: [formatPlayedOn(playedOn), RESULTS[result].word, formatRating(opponentRating)]
	}));

/** What the marks and the line are, under the chart. */
export function mapNote({ format, matches, olderMatchesCount }: MatchMap, line: boolean): string {
	return [
		`Each mark is one match, as high as the ${otherRating(format)} just before it.`,
		format === 'doubles' && 'In doubles, that is the average of the two players.',
		line &&
			'The line is your own rating, by the day each change was recorded, so it can be later than the match.',
		'These values can change when ratings are recalculated.',
		olderMatchesCount > 0 && `The map shows your newest ${matches.length} matches.`,
		olderMatchesCount === 1 && "1 older one isn't shown.",
		olderMatchesCount > 1 && `${olderMatchesCount} older ones aren't shown.`
	]
		.filter(Boolean)
		.join(' ');
}

/** The matches that count and are on no map, or null for none. The backend never says why. */
export function mapLeftOut({ state, matchesLeftOut }: MatchMap): string | null {
	if (matchesLeftOut === 0) return null;
	const more = state === 'empty' ? '' : 'more ';
	return matchesLeftOut === 1
		? `1 ${more}match that counts isn't on the map. Its ratings may not be worked out yet, it may not have been rated, or a player's account may be inactive.`
		: `${matchesLeftOut} ${more}matches that count aren't on the map. Their ratings may not be worked out yet, they may not have been rated, or a player's account may be inactive.`;
}

/** What shows before there are enough matches for a map. */
export function mapUnlock(map: MatchMap): ChartUnlockProps {
	const { format, state, minimum, needed, matchesCompared } = map;
	if (state === 'empty') {
		return {
			text: `You have no ${FORMAT_LABELS[format]} matches with ratings yet.`,
			unlock: `Your map shows here after ${minimum}.`
		};
	}
	return {
		text: `You have ${formatMatches(matchesCompared, format)} with ratings.`,
		unlock: `Your map shows here after ${needed} more.`
	};
}

/**
 * The moment a match is drawn at: the start of its day in the player's own time zone, where
 * `formatRecordedAt` puts the days of the rating changes too. Its date has no time of its own.
 */
export function playedAt({ playedOn }: MappedMatch): number {
	const [year, month, day] = playedOn.split('-').map(Number);
	return new Date(year, month - 1, day).getTime();
}

/** One point of the line: when a change was recorded, and the rating after it, as sent. */
export type LinePoint = { time: number; value: number };

/**
 * The part of your rating history the map has room for, oldest first: the changes in its format
 * from the start of the first match's day on. It breaks where a recount removed the rating. A
 * change that stands alone draws no line, so it is left out.
 */
export function mapLine(
	history: readonly RatingChange[],
	{ format, matches }: MatchMap
): LinePoint[][] {
	if (matches.length === 0) return [];
	const from = playedAt(matches[0]);
	const recorded = history.filter((change) => Date.parse(change.recordedAt) >= from);
	return chartSeries(recorded, format)
		.segments.filter((run) => run.length > 1)
		.map((run) => run.map(({ recordedAt, value }) => ({ time: Date.parse(recordedAt), value })));
}

/** The ends of the time scale: the first match, and the last match or change of the line. */
export function mapTimes(
	matches: readonly MappedMatch[],
	line: readonly (readonly LinePoint[])[]
): [number, number] {
	const played = matches.map(playedAt);
	const recorded = line.flatMap((run) => run.map((point) => point.time));
	return [Math.min(...played), Math.max(...played, ...recorded)];
}

/** Marks whose centers are this close can't be told apart by a press. */
const OVERLAP = 8;

/** The marks at the spot of mark `index`, that one included, in the order given. */
export function marksAt(
	marks: readonly { readonly x: number; readonly y: number }[],
	index: number
): number[] {
	const { x, y } = marks[index];
	return marks.flatMap((mark, at) => (Math.hypot(mark.x - x, mark.y - y) <= OVERLAP ? [at] : []));
}

/** Names the list of the matches at one spot. */
export const spotTitle = (count: number) => `${count} matches at this spot`;
