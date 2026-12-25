import type { OpenComponents } from '#lib/api/index.js';
import type { InfoTerm } from '#lib/ui/info-popover/index.js';
import type { ReliabilityLevel } from '#lib/ui/reliability-meter/index.js';
import type {
	PlayerRatings,
	Rating,
	RatingChange,
	RatingChangeKind,
	RatingFormat,
	RatingHistoryPage,
	ReliabilityPath
} from './types.js';

type PlayerRatingsOut = OpenComponents['schemas']['PlayerRatingsOut'];
type PlayerRatingLookupOut = OpenComponents['schemas']['PlayerRatingLookupOut'];
type RatingOut = OpenComponents['schemas']['RatingOut'];
type LookupRatingOut = OpenComponents['schemas']['LookupRatingOut'];
type ReliabilityPathOut = OpenComponents['schemas']['ReliabilityPathOut'];
type PagedRatingHistoryItemOut = OpenComponents['schemas']['PagedRatingHistoryItemOut'];
type RatingHistoryItemOut = OpenComponents['schemas']['RatingHistoryItemOut'];

/** Each format's name. */
export const FORMAT_LABELS: Readonly<Record<RatingFormat, string>> = {
	singles: 'Singles',
	doubles: 'Doubles',
	mixed_doubles: 'Mixed doubles',
	doubles_women: "Women's doubles",
	doubles_men: "Men's doubles"
};

/**
 * The main formats, Singles and Doubles, which come first everywhere (maintainer rule,
 * 2026-11-29). Copy never calls them "official" or an OPEN rating (hard rule 3).
 */
export const MAIN_FORMATS: readonly RatingFormat[] = ['doubles', 'singles'];

/** The doubles breakdown: mixed, women's and men's doubles. The app reads and orders them but shows none, after the main ones. */
export const BREAKDOWN_FORMATS: readonly RatingFormat[] = [
	'mixed_doubles',
	'doubles_women',
	'doubles_men'
];

/** The one order every list of formats follows: the main formats, then the breakdown. */
export const FORMAT_ORDER: readonly RatingFormat[] = [...MAIN_FORMATS, ...BREAKDOWN_FORMATS];

const ORDER = FORMAT_ORDER;

function toReliabilityPath(dto: ReliabilityPathOut): ReliabilityPath {
	return {
		newContacts: dto.matches_needed_new_contacts,
		sameContacts: dto.matches_needed_same_contacts,
		verifiedNeeded: dto.verified_matches_needed,
		connectivityCapped: dto.connectivity_capped,
		assumedMatch: {
			type: dto.assumed_match.match_type,
			bestOf: dto.assumed_match.best_of,
			gameTarget: dto.assumed_match.game_target
		}
	};
}

function toRating(format: RatingFormat, dto: RatingOut | LookupRatingOut): Rating {
	return {
		format,
		value: dto.rating,
		reliability: dto.reliability,
		reliabilityLevel: dto.reliability_level,
		established: dto.established,
		demonstration: dto.demonstration,
		updatedAt: dto.updated_at,
		matchesPlayed: dto.matches_played,
		lastPlayed: dto.last_played,
		// Only the rating lookup sends one, and the number is kept as sent.
		percentile: 'percentile' in dto ? dto.percentile : null,
		// An older backend sends no such field.
		reliabilityPath: dto.reliability_path ? toReliabilityPath(dto.reliability_path) : null
	};
}

/**
 * The ratings the backend sent, in `FORMAT_ORDER`, from the rating lookup (with percentiles) or a
 * plain ratings read. A format the app doesn't know is left out.
 */
export function toPlayerRatings(dto: PlayerRatingsOut | PlayerRatingLookupOut): PlayerRatings {
	const ratings: Rating[] = [];
	for (const format of ORDER) {
		const entry = dto.ratings[format];
		if (entry) ratings.push(toRating(format, entry));
	}
	return { ratings, demonstration: dto.demonstration };
}

/**
 * What reliability means, for the ratings info popover (frontend#285, frontend#576). The tiles show
 * only the level, so the longer meaning is here: what it measures, what raises and lowers it, and
 * what it is not. No number or threshold of ours.
 */
export const RATING_TERMS = {
	reliability: {
		term: 'Reliability',
		text: 'How settled a rating is, and how much varied play it rests on. New: only a few matches so far. Building: more matches, still settling. Reliable: settled, with enough matches from a tournament, a league or verified recreational play.'
	},
	raises: {
		term: 'What raises reliability',
		text: 'It goes up with play. Matches from a tournament, a league or verified recreational play count more than self-reported matches. Playing with and against different people also helps. Self-reported matches alone never bring a rating to Reliable.'
	},
	lowers: {
		term: 'What lowers reliability',
		text: 'It goes down slowly during a break from play.'
	},
	isNot: {
		term: 'What reliability is not',
		text: 'It is not a measure of skill and does not change the rating.'
	}
} as const;

/**
 * What each reliability level means, in one sentence, for Simple Home (frontend#759). The same
 * words as the levels in `RATING_TERMS.reliability`, which a test keeps in step.
 */
export const LEVEL_MEANINGS: Readonly<Record<ReliabilityLevel, string>> = {
	new: 'Only a few matches so far.',
	building: 'More matches, still settling.',
	reliable:
		'Settled, with enough matches from a tournament, a league or verified recreational play.'
};

/** The link after "What reliability is not". */
export const ENGINE_DOCS_LINK_TEXT = 'See exactly how it is calculated';

/**
 * A release of digits and dots, then optional segments of letters and digits, the first one joined
 * on or each led by a dot or a hyphen, as in 1.1.0rc1, 0.3.0.dev0 or 1.0.0-rc.1 (the engine's
 * Python package version, PEP 440). No empty segment and no trailing dot or hyphen.
 */
const PLAIN_VERSION = /^\d+(?:\.\d+)*[0-9A-Za-z]*(?:[.-][0-9A-Za-z]+)*$/;

/**
 * The engine's reliability docs at the tag of `version`, the engine version the backend reports.
 * `null` for anything that is not a plain version, so an odd answer never makes a broken link.
 */
export function engineDocsUrl(version: string): string | null {
	if (!PLAIN_VERSION.test(version)) return null;
	return `https://github.com/openpickleball/engine/blob/v${version}/docs/model.md#reliability`;
}

/** Ratings to two decimals. */
export function formatRating(value: number): string {
	return value.toFixed(2);
}

/** "212 matches", or "1 match". */
export function formatMatchesPlayed(count: number): string {
	return `${count} ${count === 1 ? 'match' : 'matches'}`;
}

// The backend sends a calendar date ("2026-11-02"), read as midnight UTC. Format it in UTC, so no
// time zone moves it to the day before.
// The same day, month and year as the rating history list ("17 Nov 2026").
const DATE_OPTIONS: Intl.DateTimeFormatOptions = {
	day: 'numeric',
	month: 'short',
	year: 'numeric'
};
const LAST_PLAYED_FORMAT = new Intl.DateTimeFormat('en-GB', { ...DATE_OPTIONS, timeZone: 'UTC' });

/** "2 Nov 2026" for a calendar date (`YYYY-MM-DD`), the same in every time zone. */
export function formatPlayedOn(date: string): string {
	return LAST_PLAYED_FORMAT.format(new Date(date));
}

/** "Last played 2 Nov 2026", or `null` when the date is missing or not a date. */
export function formatLastPlayed(lastPlayed: string | null): string | null {
	if (lastPlayed === null) return null;
	const date = new Date(lastPlayed);
	return Number.isNaN(date.getTime()) ? null : `Last played ${LAST_PLAYED_FORMAT.format(date)}`;
}

/** The matches the backend's estimate assumes, by kind. */
const ASSUMED_MATCHES: Readonly<Record<ReliabilityPath['assumedMatch']['type'], string>> = {
	tournament: 'tournament matches',
	league: 'league matches',
	rec_verified: 'verified recreational matches',
	self_reported: 'self-reported matches'
};

const VERIFIED_PLAY = 'a tournament, a league or verified recreational play';

/** "8 more matches", or "1 more match". */
function moreMatches(count: number): string {
	return `${count} more ${count === 1 ? 'match' : 'matches'}`;
}

/**
 * About how many more matches would bring a rating to Reliable, as the backend estimates it
 * (frontend#576), or `null` when there is nothing to say: no estimate, a rating that is Reliable
 * already, or one that more matches alone can't bring there. The numbers are as sent. A count of 0
 * on a rating that is not Reliable says nothing, so it is taken as no count.
 */
export function nextStepText(rating: Rating): string | null {
	const path = rating.reliabilityPath;
	if (!path || rating.reliabilityLevel === 'reliable' || path.connectivityCapped) return null;
	const { newContacts, sameContacts, verifiedNeeded, assumedMatch } = path;
	const people = rating.format === 'singles' ? 'new opponents' : 'new partners and opponents';

	let counts: string;
	if (newContacts) {
		const orSame = sameContacts ? `, or about ${sameContacts} with the same people` : '';
		counts = `About ${moreMatches(newContacts)} with ${people} to reach Reliable${orSame}.`;
	} else if (sameContacts) {
		counts = `About ${moreMatches(sameContacts)} with the same people to reach Reliable.`;
	} else if (verifiedNeeded) {
		return `At least ${moreMatches(verifiedNeeded)} from ${VERIFIED_PLAY} to reach Reliable.`;
	} else {
		return null;
	}

	const verified = verifiedNeeded
		? ` Of those, at least ${verifiedNeeded} must be from ${VERIFIED_PLAY}.`
		: '';
	const { type, bestOf, gameTarget } = assumedMatch;
	const games = `best of ${bestOf} ${bestOf === 1 ? 'game' : 'games'} to ${gameTarget}`;
	return `${counts}${verified} This is an estimate for ${ASSUMED_MATCHES[type]}, ${games}. Other matches can count for more or less.`;
}

/**
 * What the ratings info popover says about the ratings on the tiles (frontend#562): what
 * reliability means, with a link to how it is calculated at `engineVersion` when that is a plain
 * version (frontend#576), then a term per format with how many matches it rests on and when it was
 * last played. Only what the backend sent, and a format with neither has no term: it holds the count and the date back on a doubles category for another
 * player. The Privacy Policy says a player sees the count and the date with each rating.
 *
 * With `yours`, the player's own ratings, each format's term is followed by its next step toward
 * Reliable. It is advice to the player, so it is left out for anyone else's ratings.
 */
export function ratingTerms(
	ratings: readonly Rating[],
	engineVersion?: string | null,
	yours = false
): InfoTerm[] {
	const href = engineVersion ? engineDocsUrl(engineVersion) : null;
	const terms: InfoTerm[] = [
		RATING_TERMS.reliability,
		RATING_TERMS.raises,
		RATING_TERMS.lowers,
		href
			? { ...RATING_TERMS.isNot, link: { href, text: ENGINE_DOCS_LINK_TEXT } }
			: RATING_TERMS.isNot
	];
	for (const rating of ratings) {
		const { format, matchesPlayed, lastPlayed } = rating;
		const facts = [
			matchesPlayed === null ? null : formatMatchesPlayed(matchesPlayed),
			formatLastPlayed(lastPlayed)
		].filter((fact) => fact !== null);
		if (facts.length > 0) {
			terms.push({
				term: FORMAT_LABELS[format],
				text: facts.map((fact) => `${fact}.`).join(' ')
			});
		}
		const nextStep = yours ? nextStepText(rating) : null;
		if (nextStep) terms.push({ term: `Next step for ${FORMAT_LABELS[format]}`, text: nextStep });
	}
	return terms;
}

/** Rating history pages hold 5 changes. */
export const HISTORY_PAGE_SIZE = 5;

function isKnownFormat(format: string): format is RatingFormat {
	return Object.hasOwn(FORMAT_LABELS, format);
}

function toRatingChange(dto: RatingHistoryItemOut): RatingChange {
	return {
		format: dto.rating_format,
		kind: dto.kind,
		value: dto.rating,
		reliability: dto.reliability,
		reliabilityLevel: dto.reliability_level,
		established: dto.established,
		demonstration: dto.demonstration,
		recordedAt: dto.recorded_at,
		match: dto.match,
		delta: dto.delta
	};
}

/**
 * One page of rating history, in the backend's order (newest first). A change in a format or of
 * a kind the app doesn't know is left out, and `count` stays the backend's total.
 */
export function toRatingHistoryPage(dto: PagedRatingHistoryItemOut): RatingHistoryPage {
	const items = dto.items
		.filter((item) => isKnownFormat(item.rating_format) && Object.hasOwn(CHANGE_KINDS, item.kind))
		.map(toRatingChange);
	// `sent` says how many rows came, so a page of rows the app left out is not taken for empty.
	return items.length === dto.items.length
		? { items, count: dto.count }
		: { items, count: dto.count, sent: dto.items.length };
}

/**
 * What each kind of change means, in plain words. True to the backend (`apps/ratings`): a
 * confirmed match that counts updates the rating in its format (`live_update`). When a match is
 * changed, voided or recorded late, every match is counted again, and each rating that comes out
 * different gets an entry (`replay`). When that recount gives no rating in a format any more, the
 * entry holds the numbers that were removed (`removed`). No copy says "replay" or "engine".
 */
export const CHANGE_KINDS: Readonly<Record<RatingChangeKind, { title: string; text: string }>> = {
	live_update: {
		title: 'After a match',
		text: 'A match that counts updated this rating.'
	},
	replay: {
		title: 'Recounted',
		text: 'All matches were counted again, for example after a match was changed or recorded late.'
	},
	removed: {
		title: 'Removed',
		text: 'All matches were counted again and this rating no longer applies.'
	}
};

const RECORDED_FORMAT = new Intl.DateTimeFormat('en-GB', DATE_OPTIONS);

/** "17 Nov 2026", in the viewer's time zone. Falls back to the text it was given. */
export function formatRecordedAt(recordedAt: string): string {
	const date = new Date(recordedAt);
	return Number.isNaN(date.getTime()) ? recordedAt : RECORDED_FORMAT.format(date);
}

/** "1–5 of 12" for the page that starts at `offset` and shows `shown` changes. */
export function historyRangeLabel(offset: number, shown: number, count: number): string {
	if (shown === 0) return `0 of ${count}`;
	return `${offset + 1}–${offset + shown} of ${count}`;
}
