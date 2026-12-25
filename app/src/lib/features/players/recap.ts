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
import type { RecapCounts, YearRating } from './types.js';

/**
 * The words every recap shares (frontend#807, frontend#915), on the page and on its cards, all from
 * the figures the backend sent. A recap gives its span: the season's in `season-recap.ts`, the
 * month's in `month-recap.ts` and the event's in `event-recap.ts`. A tile and its picture come from
 * one place, so they can't differ. Nothing here works out a difference between two ratings, or names
 * another player.
 */

export const RECAP_NOTE =
	'Pending, disputed, voided and on hold matches are left out. Singles and doubles are counted together. A close game is one won by 1 or 2 points.';

/** What a recap covers, in the words its tiles and cards need. */
export type RecapSpan = {
	/** The line over a picture's number, such as "2026 so far". */
	kicker: string;
	/** In a sentence, after "on OPEN": "in 2026 so far". */
	said: string;
	/** In a file name: "2026". */
	file: string;
	/**
	 * The event's name, for the event's recap only. It takes the kicker's place while the player has
	 * it on, and is nowhere else: not in the share text or the file name.
	 */
	event?: string;
};

/** What a year's or a month's ratings need beside the span. */
export type RecapRatingSpan = RecapSpan & {
	/** After "Before", "First in" and "Latest in": "2026". */
	short: string;
	/** In the card's title: "2026". */
	full: string;
	/** Goes beside the format on the picture, for a month, whose labels don't say the year. */
	period?: string;
};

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

/** "1 match", "3 matches". */
export const matchCount = (count: number) => `${count} ${plural(count, 'match', 'matches')}`;

/** The figures of a ready recap. A part with nothing in it is left out. */
export function tilesOf(recap: RecapCounts, span: RecapSpan): RecapTile[] {
	const { matchesPlayed, daysPlayed, bestWinStreak, closeGames, partner } = recap;
	const { said } = span;
	const card = (
		title: string,
		file: string,
		text: string,
		{ lead = '', ...picture }: { figure: string; caption: string; lead?: string }
	): ShareCard => ({
		title,
		fileName: `open-${span.file}-${file}.png`,
		text,
		event: span.event,
		spec: (name, event) =>
			statSpec(name, { kicker: `${lead}${event?.trim() || span.kicker}`, ...picture })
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
				`I played ${matchCount(matchesPlayed)} on OPEN ${said}.`,
				matches
			)
		},
		{
			key: 'days',
			...days,
			card: card(
				'Share your days played',
				'days-played',
				`My matches on OPEN ${said} were on ${daysPlayed} ${plural(daysPlayed, 'day', 'days')}.`,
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
							`My best run on OPEN ${said} is ${figure} wins in a row.`,
							{ lead: 'Best run · ', figure, caption: 'wins in a row' }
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
							`I won ${close.figure} close games on OPEN ${said}.`,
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
				`I played ${mine} on OPEN ${said} with my most frequent partner.`,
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

/** The ratings around a year or a month, one entry per format sent, Doubles first. */
export function ratingsOf(ratings: readonly YearRating[], span: RecapRatingSpan): RecapRating[] {
	const { short, full, period, said, file } = span;
	return MAIN_FORMATS.flatMap((format) => ratings.filter((one) => one.format === format)).map(
		({ format, firstRated, before, after }) => {
			const label = FORMAT_LABELS[format];
			const shown = [
				...(before ? [{ label: `${firstRated ? 'First in' : 'Before'} ${short}`, ...before }] : []),
				{ label: `Latest in ${short}`, ...after }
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
					title: `Share your ${label} rating in ${full}`,
					fileName: `open-${file}-${format}-rating.png`,
					text: `My ${label} rating on OPEN ${said}. It is a ${RATING_KIND} rating.`,
					spec: (name) => recapRatingSpec(name, format, shown, period)
				}
			};
		}
	);
}

/**
 * What an empty or sparse recap of a year or a month says, with the numbers as sent. `period` is
 * "2026" or "September 2026", and `current` whether it is under way. With some matches it never says
 * that they count: a player's own report that an organizer or an app confirmed is among them, and
 * that is not rated until a player on each team confirms it.
 */
export function unlockOf(
	{ state, minimum, needed, matchesPlayed }: RecapCounts,
	period: string,
	current: boolean
): Pick<ChartUnlockProps, 'text' | 'unlock'> {
	const matches = matchCount(matchesPlayed);
	if (!current) {
		return {
			text:
				state === 'empty'
					? `You have no matches that count in ${period}.`
					: `OPEN has ${matches} for your ${period} recap.`,
			unlock: `A recap needs ${minimum} matches.`
		};
	}
	return state === 'empty'
		? {
				text: `You have no matches that count in ${period} yet.`,
				unlock: `Your recap shows here after ${minimum} matches.`
			}
		: {
				text: `OPEN has ${matches} for your ${period} recap so far.`,
				unlock: `Play ${needed} more to see it.`
			};
}
