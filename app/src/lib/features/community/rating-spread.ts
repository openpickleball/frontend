import {
	valueAxis,
	type ChartColumn,
	type ChartRow,
	type ChartUnlockProps,
	type ValueAxis
} from '#lib/ui/chart/index.js';
import {
	MATCH_CHART_MISSING,
	countLabel,
	countWords,
	dateText,
	list,
	toRoundedCount
} from './match-charts.js';
import type { CommunityInsightsOut, OwnRatings, RatingBand, RatingSpread } from './types.js';

/**
 * The words, bands and table for "How ratings are spread" (frontend#792). Every count is rounded
 * by the API and printed in its words. As in `match-charts.ts`, nothing here adds counts up, takes
 * a share of them or says what the rounding hides. The player's rating is compared with the bands
 * exactly as the API gave it: 3.496 is in 3.0 to 3.5, though the app shows it as 3.50.
 */

export const SPREAD_TITLE = 'How ratings are spread';
export const SPREAD_HOW_TO_READ =
	'A taller bar has more players. A wider bar covers a wider range of ratings, because a range with too few players is joined with the one next to it.';

function toBand({
	name,
	rating_from: from,
	rating_to: to,
	count
}: CommunityInsightsOut['charts'][number]['groups'][number]): RatingBand {
	if (from === null || to === null) throw new Error('A rating band needs both of its ends.');
	return { name, from, to, ...toRoundedCount(count) };
}

/**
 * The spreads, one per format. A published one with no bands has nothing to show, so it is left out
 * like one that has no release. Throws for a spread the page can't read, and never looks at the
 * match charts, so a broken one of those doesn't break this.
 */
export function toRatingSpreads(dto: CommunityInsightsOut): RatingSpread[] {
	return dto.charts
		.filter(({ chart }) => chart === 'rating_spread')
		.map((chart) => {
			if (chart.rating_format === null) throw new Error('A rating spread needs its format.');
			return {
				format: chart.rating_format,
				sparse: chart.status === 'sparse',
				releasedOn: chart.released_on,
				demonstration: chart.demonstration,
				progress: chart.progress && {
					soFar: toRoundedCount(chart.progress.so_far),
					minimum: chart.progress.minimum
				},
				bands: chart.groups.map(toBand)
			};
		})
		.filter((spread) => spread.sparse || spread.bands.length > 0);
}

/** The band that holds a rating: its lower end is in it, and only the last band holds its upper. */
export function bandOf({ bands }: RatingSpread, value: number): RatingBand | undefined {
	return bands.find(
		({ from, to }) => value >= from && (value < to || (value === to && to === bands.at(-1)?.to))
	);
}

/** Where the player is: in a band, or why not. */
export type Place =
	{ kind: 'here'; value: number; band: RatingBand } | { kind: 'unrated' } | { kind: 'settling' };

/**
 * The player's place on a spread. `ratings` is null for an account with no player or no ratings.
 * Settled is the backend's `established`, and no number of ours. Null when there is nothing to
 * say: a settled rating with no band to be in.
 */
export function placeOf(spread: RatingSpread, ratings: OwnRatings): Place | null {
	const rating = ratings?.ratings.find(({ format }) => format === spread.format);
	if (!rating) return { kind: 'unrated' };
	if (!rating.established) return { kind: 'settling' };
	const band = bandOf(spread, rating.value);
	return band ? { kind: 'here', value: rating.value, band } : null;
}

/**
 * What to know about the widths of the tallest bars, if anything: a wide bar can be tall only
 * because it covers more ratings. Widths are in whole hundredths, so equal ones compare as equal.
 */
function widthNote(top: RatingBand[], others: RatingBand[]): string {
	const width = ({ from, to }: RatingBand) => Math.round((to - from) * 100);
	const size = width(top[0]);
	if (top.some((band) => width(band) !== size)) return ' These ranges are not equally wide.';
	const narrower = others.filter((band) => width(band) < size).length;
	if (narrower === 0) return '';
	const covers = top.length > 1 ? 'They cover wider ranges' : 'It covers a wider range';
	if (narrower < others.length) return ` ${covers} than some of the others.`;
	return ` ${covers} than the other${others.length > 1 ? 's' : ' one'}.`;
}

/** Which bars are tallest, by the count as sent, and whether they are wider than others. */
export function spreadSummary({ format, bands }: RatingSpread): string {
	const most = Math.max(...bands.map((band) => band.atLeast ?? 0));
	const top = bands.filter((band) => (band.atLeast ?? 0) === most);
	const others = bands.filter((band) => !top.includes(band));
	const count = `${countWords(top[0])} OPEN players`;
	const note = widthNote(top, others);
	if (others.length === 0) return `Each range of ${format} ratings has ${count}.${note}`;
	if (top.length > 1) {
		const names = list(top.map(({ name }) => name));
		return `The tallest bars in the ${format} chart are ${names}, with ${count} each.${note}`;
	}
	return `The tallest bar in the ${format} chart is ${top[0].name}, with ${count}.${note}`;
}

/**
 * The player's place in words, or why there is none. A sparse spread has no chart to speak of. The
 * rating's own number is left out, because 3.496 would read as "3.50" in "3.0 to 3.5".
 */
export function placeText(
	{ format, sparse }: RatingSpread,
	place: Place | null
): string | undefined {
	if (!place) return;
	if (place.kind === 'here') {
		return `Your ${format} rating is in the ${place.band.name} range, which has ${countWords(place.band)} OPEN players. Only you see where you are on this chart.`;
	}
	const why =
		place.kind === 'unrated'
			? `You don't have a ${format} rating yet`
			: `Your ${format} rating is still settling`;
	return sparse ? `${why}.` : `${why}, so the chart doesn't show where you are.`;
}

/**
 * How to get a settled rating, for a player with none. Matches a player records never settle a
 * rating alone, so this doesn't send them to Record a match.
 */
export function placeHelp({ format }: RatingSpread, place: Place | null): string | undefined {
	if (!place || place.kind === 'here') return;
	return `To get a settled ${format} rating, play ${format} matches in a tournament, a league or verified recreational play. Matches you record yourself can count toward your rating too, once a player on each team confirms them, but they can't settle it on their own.`;
}

/** The table, in the same order and words as the bars. */
export function spreadTable(
	{ format, bands }: RatingSpread,
	place: Place | null
): { caption: string; columns: ChartColumn[]; rows: ChartRow[] } {
	const mine = place?.kind === 'here' ? place.band : null;
	return {
		caption: `OPEN players by ${format} rating`,
		columns: [
			{ key: 'rating', label: 'Rating' },
			{ key: 'players', label: 'Players', align: 'end' }
		],
		rows: bands.map((band) => ({
			key: band.name,
			cells: [band === mine ? `${band.name} (you are here)` : band.name, countLabel(band)]
		}))
	};
}

/** What a missing or sparse chart says. Missing is not the same as too few players. */
export function spreadUnlock(spread: RatingSpread | undefined): ChartUnlockProps {
	if (!spread) return { text: MATCH_CHART_MISSING };
	const { format, progress } = spread;
	if (!progress) {
		return { text: `There isn't enough variety in ${format} ratings to show this chart yet.` };
	}
	return {
		text: `There aren't enough OPEN players with a settled ${format} rating for this chart yet.`,
		unlock: `It opens at ${progress.minimum.toLocaleString('en-US')} players.`,
		progress: { atLeast: progress.soFar.atLeast }
	};
}

/** When the chart was made, and whom it counts. */
export function spreadNote({ releasedOn }: RatingSpread): string {
	return `As of ${dateText(releasedOn)}. Numbers are rounded down and updated once a week. The chart counts players aged 18 or older who appear in rankings and have a settled rating. A rating that just changed may not be counted until a later update.`;
}

/** The whole ratings to label, or every second one when only `room` labels or fewer fit. */
export function ratingTicks({ bands }: RatingSpread, room: number): number[] {
	const first = Math.ceil(bands[0].from);
	const last = Math.floor(bands[bands.length - 1].to);
	const all = Array.from({ length: Math.max(0, last - first + 1) }, (_, index) => first + index);
	return all.length <= room ? all : all.filter((_, index) => index % 2 === 0);
}

// 10, 20, 50, 100 and so on: the API rounds each count to a 10.
const COUNT_STEPS = [1, 2, 3, 4, 5, 6].flatMap((power) =>
	[1, 2, 5].map((step) => step * 10 ** power)
);

/** The count axis, always from 0, so a bar's height is its count as sent. */
export function countAxis({ bands }: RatingSpread): ValueAxis {
	return valueAxis([0, ...bands.map((band) => band.atLeast ?? 0), COUNT_STEPS[0]], COUNT_STEPS);
}
