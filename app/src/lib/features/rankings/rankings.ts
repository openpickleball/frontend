import type { OpenComponents, OpenPaths } from '#lib/api/index.js';
import type { AreaChoice } from './area.js';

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

/** A region, and a city in it, as the backend holds the player's place. Empty strings for none. */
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
	/** The backend's `area_too_small`: the area has too few players to rank, so none are listed. */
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
		areaTooSmall: dto.area_too_small
	};
}

/**
 * The query for one page. The region and city go as they are, never trimmed or changed, and an
 * empty one is left out, so is a city with no region. `limit` is left out, so the backend sends
 * its page size. `offset` is the number of entries read so far, left out on the first page.
 */
export function rankingQuery(
	format: RankingFormat,
	area: RankingArea,
	offset: number
): RankingParams {
	const region = area.region.trim() === '' ? '' : area.region;
	const city = region && area.city.trim() !== '' ? area.city : '';
	return {
		rating_format: format,
		...(region ? { region } : {}),
		...(city ? { city } : {}),
		...(offset > 0 ? { offset } : {})
	};
}

/**
 * The pick in the address: `?format=singles&area=city`. Doubles and everywhere are left out, as
 * the Ratings page leaves its format out for Doubles. The address keeps the choice, not the
 * place: the place always comes from the player's own details.
 */
export function rankingAddress(format: RankingFormat, area: AreaChoice): string {
	const params = new URLSearchParams();
	if (format !== 'doubles') params.set('format', format);
	if (area !== 'everywhere') params.set('area', area);
	const query = params.toString();
	return query ? `?${query}` : '';
}

/**
 * The pick read back from the address. Anything other than `singles` reads as Doubles, and any
 * area other than `region` or `city` as everywhere. The page reads a choice the player's place
 * does not allow as everywhere too (`usableArea`).
 */
export function parseRankingAddress(params: URLSearchParams): {
	format: RankingFormat;
	area: AreaChoice;
} {
	const area = params.get('area');
	return {
		format: params.get('format') === 'singles' ? 'singles' : 'doubles',
		area: area === 'region' || area === 'city' ? area : 'everywhere'
	};
}

/** The two views of Players: Search, and Rankings. */
export type PlayersView = 'search' | 'rankings';

/**
 * The query string of Players for a view. Search is empty. Rankings is `?view=rankings`, with the
 * format and area read from `params` kept as `rankingAddress` writes them.
 */
export function playersAddress(view: PlayersView, params: URLSearchParams): string {
	if (view === 'search') return '';
	const { format, area } = parseRankingAddress(params);
	const picks = rankingAddress(format, area).slice(1);
	return picks ? `?view=rankings&${picks}` : '?view=rankings';
}

/** The view read from the address. Anything other than `rankings` is Search. */
export function parsePlayersView(params: URLSearchParams): PlayersView {
	return params.get('view') === 'rankings' ? 'rankings' : 'search';
}
