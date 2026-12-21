import type { OpenComponents } from '#lib/api/index.js';
import type { InfoTerm } from '#lib/ui/info-popover/index.js';
import type { ReliabilityLevel } from '#lib/ui/reliability-meter/index.js';
import type {
	PlayerRatings,
	Rating,
	RatingChange,
	RatingChangeKind,
	RatingFormat,
	RatingHistoryPage
} from './types.js';

type PlayerRatingsOut = OpenComponents['schemas']['PlayerRatingsOut'];
type RatingOut = OpenComponents['schemas']['RatingOut'];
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

function toRating(format: RatingFormat, dto: RatingOut): Rating {
	return {
		format,
		value: dto.rating,
		reliability: dto.reliability,
		reliabilityLevel: dto.reliability_level,
		importedReliability: dto.imported_reliability,
		established: dto.established,
		demonstration: dto.demonstration,
		updatedAt: dto.updated_at,
		matchesPlayed: dto.matches_played,
		lastPlayed: dto.last_played
	};
}

/** The ratings the backend sent, in `FORMAT_ORDER`. A format the app doesn't know is left out. */
export function toPlayerRatings(dto: PlayerRatingsOut): PlayerRatings {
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
 * what it is not. No number or threshold of ours, except the external one's 0 to 100.
 */
export const RATING_TERMS = {
	reliability: {
		term: 'Reliability',
		text: 'How settled a rating is, and how much varied play it rests on. New: only a few matches so far. Building: more matches, still settling. Reliable: settled, with enough matches from a tournament, a league or verified recreational play.'
	},
	raises: {
		term: 'What raises reliability',
		text: 'It goes up with play. Matches from a tournament, a league or verified recreational play count more than self-reported matches. Playing with and against different people also helps.'
	},
	lowers: {
		term: 'What lowers reliability',
		text: 'It goes down slowly during a break from play. The rules for players with only self-reported matches will tighten later, so their reliability may drop.'
	},
	isNot: {
		term: 'What reliability is not',
		text: 'It is not a measure of skill and does not change the rating.'
	},
	imported: {
		term: 'Reliability from an external rating',
		text: 'How sure the external rating it started from is, from 0 to 100.'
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

/** A reliability, 0 to 100, as a whole number. */
export function formatReliability(value: number): string {
	return `${Math.round(value)} out of 100`;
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

/** "Last played 2 Nov 2026", or `null` when the date is missing or not a date. */
export function formatLastPlayed(lastPlayed: string | null): string | null {
	if (lastPlayed === null) return null;
	const date = new Date(lastPlayed);
	return Number.isNaN(date.getTime()) ? null : `Last played ${LAST_PLAYED_FORMAT.format(date)}`;
}

/**
 * What the ratings info popover says about the ratings on the tiles (frontend#562): what
 * reliability means, with a link to how it is calculated at `engineVersion` when that is a plain
 * version (frontend#576), then a term per format with how many matches it rests on, when it was last
 * played and its reliability from an external rating. Only what the backend sent, and a format with
 * none of them has no term: it holds the count and the date back on a doubles category for another
 * player. The Privacy Policy says a player sees the count and the date with each rating.
 */
export function ratingTerms(ratings: readonly Rating[], engineVersion?: string | null): InfoTerm[] {
	const href = engineVersion ? engineDocsUrl(engineVersion) : null;
	const terms: InfoTerm[] = [
		RATING_TERMS.reliability,
		RATING_TERMS.raises,
		RATING_TERMS.lowers,
		href
			? { ...RATING_TERMS.isNot, link: { href, text: ENGINE_DOCS_LINK_TEXT } }
			: RATING_TERMS.isNot
	];
	if (ratings.some((rating) => rating.importedReliability !== null)) {
		terms.push(RATING_TERMS.imported);
	}
	for (const { format, matchesPlayed, lastPlayed, importedReliability } of ratings) {
		const facts = [
			matchesPlayed === null ? null : formatMatchesPlayed(matchesPlayed),
			formatLastPlayed(lastPlayed),
			importedReliability === null
				? null
				: `${RATING_TERMS.imported.term}: ${formatReliability(importedReliability)}`
		].filter((fact) => fact !== null);
		if (facts.length > 0) {
			terms.push({
				term: FORMAT_LABELS[format],
				text: facts.map((fact) => `${fact}.`).join(' ')
			});
		}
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
		importedReliability: dto.imported_reliability,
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
