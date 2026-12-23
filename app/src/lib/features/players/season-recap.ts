import type { MatchFormat } from '#lib/domain/index.js';
import type { ChartUnlockProps } from '#lib/ui/chart/index.js';
import { RATING_KIND } from '#lib/ui/demonstration-badge/index.js';
import type { ReliabilityLevel } from '#lib/ui/reliability-meter/index.js';
import { FORMAT_LABELS, MAIN_FORMATS, formatRating } from './ratings.js';
import {
	CLOSE_GAMES_CARD_MINIMUM,
	STREAK_CARD_MINIMUM,
	recapRatingSpec,
	statSpec,
	type ShareCard
} from './share-card.js';
import type { SeasonRecap } from './types.js';

/**
 * The words of the season recap (frontend#807), on the page and on its cards, all from the figures
 * the backend sent. A tile and its picture come from one place, so they can't differ. Nothing here
 * works out a difference between two ratings, or names another player.
 */

export const RECAP_PAGE_NAME = 'Season recap';
export const YEAR_PARAM = 'year';
export const RECAP_NOTE =
	'Pending, disputed, voided and on hold matches are left out. Singles and doubles are counted together. A close game is one won by 1 or 2 points.';

/** The two years with a recap to pick, by the device's calendar: this year, then last year. */
export function recapYears(now: Date = new Date()): readonly [number, number] {
	return [now.getFullYear(), now.getFullYear() - 1];
}

/** The year in the address, or this year for anything but one of `years`. */
export function parseRecapYear(raw: string | null, years: readonly [number, number]): number {
	return years.find((year) => String(year) === raw) ?? years[0];
}

/** The address's query for a year, with the format pick kept for the way back to Insights. */
export function recapQuery(year: number, format: string): string {
	return `?${YEAR_PARAM}=${year}${format.replace('?', '&')}`;
}

/** "2026 so far" for the year under way, and the year alone for one that is over. */
const yearWords = (year: number, thisYear: number) =>
	year === thisYear ? `${year} so far` : String(year);

export const recapTitle = (year: number, thisYear: number) => `Your ${yearWords(year, thisYear)}`;
export const recapRatingsTitle = (year: number) => `Your ratings in ${year}`;

export type RecapTile = {
	key: 'matches' | 'days' | 'run' | 'close' | 'partner';
	figure: string;
	/** The line after the figure. */
	caption: string;
	/** Null when there is too little for a card. */
	card: ShareCard | null;
};

/** `one` for a count of 1, `more` for any other. */
const plural = (count: number, one: string, more: string) => (count === 1 ? one : more);

/** The figures of a ready recap. A part with nothing in it is left out. */
export function recapTiles(recap: SeasonRecap, thisYear: number): RecapTile[] {
	const { year, matchesPlayed, daysPlayed, bestWinStreak, closeGames, partner } = recap;
	const when = yearWords(year, thisYear);
	const card = (
		title: string,
		file: string,
		text: string,
		picture: { figure: string; caption: string; kicker?: string }
	): ShareCard => ({
		title,
		fileName: `open-${year}-${file}.png`,
		text,
		spec: (name) => statSpec(name, { kicker: when, ...picture })
	});

	const matches = {
		figure: String(matchesPlayed),
		caption: plural(matchesPlayed, 'match played', 'matches played')
	};
	const days = {
		figure: String(daysPlayed),
		caption: plural(daysPlayed, 'day played', 'days played')
	};
	const tiles: RecapTile[] = [
		{
			key: 'matches',
			...matches,
			card: card(
				'Share your matches played',
				'matches-played',
				`I played ${matchesPlayed} ${plural(matchesPlayed, 'match', 'matches')} on OPEN in ${when}.`,
				matches
			)
		},
		{
			key: 'days',
			...days,
			card: card(
				'Share your days played',
				'days-played',
				`My matches on OPEN in ${when} were on ${daysPlayed} ${plural(daysPlayed, 'day', 'days')}.`,
				days
			)
		}
	];

	if (bestWinStreak > 0) {
		const figure = String(bestWinStreak);
		tiles.push({
			key: 'run',
			figure,
			caption: plural(bestWinStreak, 'win in your best run', 'wins in your best run'),
			card:
				bestWinStreak < STREAK_CARD_MINIMUM
					? null
					: card(
							'Share your best run',
							'best-run',
							`My best run on OPEN in ${when} is ${figure} wins in a row.`,
							{ kicker: `Best run · ${when}`, figure, caption: 'wins in a row' }
						)
		});
	}

	const played = closeGames.won + closeGames.lost;
	if (played > 0) {
		const close = {
			figure: `${closeGames.won} of ${played}`,
			caption: plural(played, 'close game won', 'close games won')
		};
		tiles.push({
			key: 'close',
			...close,
			card:
				played < CLOSE_GAMES_CARD_MINIMUM
					? null
					: card(
							'Share your close games',
							'close-games',
							`I won ${close.figure} close games on OPEN in ${when}.`,
							close
						)
		});
	}

	if (partner) {
		const { matchesTogether, doublesMatches } = partner;
		const together = {
			figure: `${matchesTogether} of ${doublesMatches}`,
			caption: `doubles ${plural(doublesMatches, 'match', 'matches')} with your most frequent partner`
		};
		const mine =
			doublesMatches === 1
				? 'my 1 doubles match'
				: `${matchesTogether} of my ${doublesMatches} doubles matches`;
		tiles.push({
			key: 'partner',
			...together,
			card: card(
				'Share your partner matches',
				'partner-matches',
				`I played ${mine} on OPEN in ${when} with my most frequent partner.`,
				together
			)
		});
	}
	return tiles;
}

export type RecapRating = {
	format: MatchFormat;
	/** The format's name. */
	label: string;
	/** One or two, the oldest first. `rating` is to two decimals, as on every tile. */
	ratings: { label: string; rating: string; level: ReliabilityLevel }[];
	card: ShareCard;
};

/** The ratings around the year, one entry per format sent, Doubles first. */
export function recapRatings({ year, ratings }: SeasonRecap, thisYear: number): RecapRating[] {
	return MAIN_FORMATS.flatMap((format) => ratings.filter((one) => one.format === format)).map(
		({ format, firstRated, before, after }) => {
			const label = FORMAT_LABELS[format];
			const shown = [
				...(before ? [{ label: `${firstRated ? 'First in' : 'Before'} ${year}`, ...before }] : []),
				{ label: `Latest in ${year}`, ...after }
			].map((one) => ({ label: one.label, value: one.value, level: one.reliabilityLevel }));
			return {
				format,
				label,
				ratings: shown.map((one) => ({
					label: one.label,
					rating: formatRating(one.value),
					level: one.level
				})),
				card: {
					title: `Share your ${label} rating in ${year}`,
					fileName: `open-${year}-${format}-rating.png`,
					text: `My ${label} rating on OPEN in ${yearWords(year, thisYear)}. It is a ${RATING_KIND} rating.`,
					spec: (name) => recapRatingSpec(name, format, shown)
				}
			};
		}
	);
}

/**
 * What an empty or sparse recap says, with the numbers as sent. With some matches it never says that
 * they count: a player's own report that an organizer or an app confirmed is among them, and that is
 * not rated until a player on each team confirms it.
 */
export function recapUnlock(
	{ year, state, minimum, needed, matchesPlayed }: SeasonRecap,
	thisYear: number
): Pick<ChartUnlockProps, 'text' | 'unlock'> {
	const matches = `${matchesPlayed} ${plural(matchesPlayed, 'match', 'matches')}`;
	if (year !== thisYear) {
		return {
			text:
				state === 'empty'
					? `You have no matches that count in ${year}.`
					: `OPEN has ${matches} for your ${year} recap.`,
			unlock: `A recap needs ${minimum} matches.`
		};
	}
	return state === 'empty'
		? {
				text: `You have no matches that count in ${year} yet.`,
				unlock: `Your recap shows here after ${minimum} matches.`
			}
		: {
				text: `OPEN has ${matches} for your ${year} recap so far.`,
				unlock: `Play ${needed} more to see it.`
			};
}
