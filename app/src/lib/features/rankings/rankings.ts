import type { OpenComponents, OpenPaths } from '#lib/api/index.js';
import type { ReliabilityLevel } from '#lib/ui/reliability-meter/index.js';
import type { AreaChoice } from './area.js';

type RankingOut = OpenComponents['schemas']['RankingOut'];
type ClubRankingOut = OpenComponents['schemas']['ClubRankingOut'];
type RankingEntryOut = OpenComponents['schemas']['RankingEntryOut'];
export type RankingParams = NonNullable<
	OpenPaths['/api/v1/rankings']['get']['parameters']['query']
>;

/**
 * The two formats the page offers. Mixed, men's and women's doubles are for the player only
 * (maintainer rule, 2026-11-29), so the page never asks for them.
 */
export const RANKING_FORMATS = ['doubles', 'singles'] as const;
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
	reliabilityLevel: ReliabilityLevel;
	/** The backend's `demonstration`: this figure is a demonstration one. */
	demonstration: boolean;
};

/** One page of a ranking. */
export type RankingPage = {
	entries: RankingEntry[];
	hasMore: boolean;
	/** The backend's `area_too_small`: the area has too few players to rank, so none are listed. */
	areaTooSmall: boolean;
	/** The backend's `demonstration` for the page: its figures are demonstration ones. */
	demonstration: boolean;
};

function toRankingEntry(dto: RankingEntryOut): RankingEntry {
	return {
		rank: dto.rank,
		code: dto.code,
		displayName: dto.display_name,
		rating: dto.rating,
		reliability: dto.reliability,
		reliabilityLevel: dto.reliability_level,
		demonstration: dto.demonstration
	};
}

export function toRankingPage(
	dto: Pick<RankingOut, 'entries' | 'has_more' | 'area_too_small' | 'demonstration'>
): RankingPage {
	return {
		entries: dto.entries.map(toRankingEntry),
		hasMore: dto.has_more,
		areaTooSmall: dto.area_too_small,
		demonstration: dto.demonstration
	};
}

/** A club's ranking has no area, so none is ever too small. */
export const toClubRankingPage = (dto: ClubRankingOut): RankingPage =>
	toRankingPage({ ...dto, area_too_small: false });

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
