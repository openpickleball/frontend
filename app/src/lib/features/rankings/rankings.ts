import type { OpenComponents, OpenPaths } from '#lib/api/index.js';

type RankingOut = OpenComponents['schemas']['RankingOut'];
type RankingEntryOut = OpenComponents['schemas']['RankingEntryOut'];
export type RankingParams = NonNullable<
	OpenPaths['/api/v1/rankings']['get']['parameters']['query']
>;

/**
 * The two formats the page offers. Mixed, men's and women's doubles are for the player only
 * (maintainer rule, 2026-11-29), so the page never asks for them.
 */
export const RANKING_FORMATS = ['singles', 'doubles'] as const;
export type RankingFormat = (typeof RANKING_FORMATS)[number];

/**
 * How deep a ranking goes: the backend lists at most this many (`RANKING_DEPTH`, 100 by default,
 * in `list_rankings`' `offset` description). The page only says so; it never counts or stops
 * on it, because `has_more` says when the list ends.
 */
export const RANKING_DEPTH = 100;

/** A region, and a city in it. Empty strings for none. */
export type RankingArea = { region: string; city: string };

/** No area: the ranking everywhere. */
export const EVERYWHERE: RankingArea = Object.freeze({ region: '', city: '' });

/** One row, as the backend sent it. The app ranks, sorts and filters nothing. */
export type RankingEntry = {
	rank: number;
	code: string;
	displayName: string;
	rating: number;
	reliability: number;
	importedReliability: number | null;
	provisional: boolean;
};

/** One page of a ranking. */
export type RankingPage = {
	entries: RankingEntry[];
	hasMore: boolean;
	asOf: string | null;
	areaTooSmall: boolean;
};

function toRankingEntry(dto: RankingEntryOut): RankingEntry {
	return {
		rank: dto.rank,
		code: dto.code,
		displayName: dto.display_name,
		rating: dto.rating,
		reliability: dto.reliability,
		importedReliability: dto.imported_reliability,
		provisional: dto.provisional
	};
}

export function toRankingPage(dto: RankingOut): RankingPage {
	return {
		entries: dto.entries.map(toRankingEntry),
		hasMore: dto.has_more,
		asOf: dto.as_of,
		areaTooSmall: dto.area_too_small
	};
}

/** The area as it is sent: trimmed, and a city with no region left out. */
export function areaQuery(area: RankingArea): RankingArea {
	const region = area.region.trim();
	return { region, city: region ? area.city.trim() : '' };
}

/** True when a region is set. */
export function hasArea(area: RankingArea): boolean {
	return areaQuery(area).region !== '';
}

/**
 * The query for one page. An empty region or city is left out, and so is `limit`, so the backend
 * sends its page size. `offset` is the number of entries read so far, left out on the first page.
 */
export function rankingQuery(
	format: RankingFormat,
	area: RankingArea,
	offset: number
): RankingParams {
	const { region, city } = areaQuery(area);
	return {
		rating_format: format,
		...(region ? { region } : {}),
		...(city ? { city } : {}),
		...(offset > 0 ? { offset } : {})
	};
}

/**
 * The pick in the address: `?format=singles&region=...&city=...`, empty for Doubles everywhere,
 * as the Ratings page leaves its format out for Doubles.
 */
export function rankingAddress(format: RankingFormat, area: RankingArea): string {
	const { region, city } = areaQuery(area);
	const params = new URLSearchParams();
	if (format !== 'doubles') params.set('format', format);
	if (region) params.set('region', region);
	if (city) params.set('city', city);
	const query = params.toString();
	return query ? `?${query}` : '';
}

/** The backend's longest region or city, in characters (code points), as its `maxLength`. */
export const RANKING_AREA_MAX_LENGTH = 100;

const tooLong = (text: string) => [...text].length > RANKING_AREA_MAX_LENGTH;

/**
 * The pick read back from the address. Any format other than `singles` or `doubles` reads as
 * Doubles, and a city with no region as everywhere, because the page never sends a city alone.
 * A region or city longer than the backend takes also reads as everywhere, so the page never
 * asks for what the backend refuses.
 */
export function parseRankingAddress(params: URLSearchParams): {
	format: RankingFormat;
	area: RankingArea;
} {
	const format = params.get('format') === 'singles' ? 'singles' : 'doubles';
	const area = areaQuery({ region: params.get('region') ?? '', city: params.get('city') ?? '' });
	if (tooLong(area.region) || tooLong(area.city)) return { format, area: EVERYWHERE };
	return { format, area };
}

// The backend sends a calendar date ("2026-12-02"), read as midnight UTC. Format it in UTC, so no
// time zone moves it to the day before, in the day, month and year the ratings use.
const UPDATED_FORMAT = new Intl.DateTimeFormat('en-GB', {
	day: 'numeric',
	month: 'short',
	year: 'numeric',
	timeZone: 'UTC'
});

/** "Updated 2 Dec 2026", or `null` when the date is missing or not a date. */
export function formatUpdated(asOf: string | null): string | null {
	if (asOf === null) return null;
	const date = new Date(asOf);
	return Number.isNaN(date.getTime()) ? null : `Updated ${UPDATED_FORMAT.format(date)}`;
}
