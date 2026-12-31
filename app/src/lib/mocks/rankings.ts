import type { components } from '../api/generated/open';
import { listedMembers } from './clubs';
import { RANKING_AS_OF, type FixtureRankingRating } from './fixtures';
import { reliabilityLevel } from './rating-labels';
import type { FieldIssue, MockPlayer, MockStore } from './store';

type RankingOut = components['schemas']['RankingOut'];
type ClubRankingOut = components['schemas']['ClubRankingOut'];
type OfficialRatingFormat = components['schemas']['OfficialRatingFormat'];

/**
 * `list_rankings`' limits, from the backend's settings (`RANKING_PAGE_SIZE`, `RANKING_DEPTH`,
 * `RANKING_AREA_MINIMUM` in `config/settings.py`). The schema states the first two only in the
 * `limit` and `offset` descriptions ("25 by default", "100 by default"), not as numbers.
 */
export const RANKING_PAGE_SIZE = 25;
export const RANKING_DEPTH = 100;
export const RANKING_AREA_MINIMUM = 5;
export const RANKING_AREA_MAX_LENGTH = 100;

/**
 * `OfficialRatingFormat`: only the two official OPEN ratings have rankings (backend ADR 0103).
 * Mixed, men's and women's doubles are category stats, so `list_rankings` refuses them with a 422.
 */
export const RANKING_FORMATS: readonly OfficialRatingFormat[] = ['singles', 'doubles'];

/** What every ranking takes. */
export type ClubRankingQuery = { format: OfficialRatingFormat; limit: number; offset: number };
export type RankingQuery = ClubRankingQuery & { region: string | null; city: string | null };
type Parsed<Query> = { ok: true; value: Query } | { ok: false; issues: FieldIssue[] };

/**
 * `_area_text` in `apps/ratings/schemas.py`: stripped, with fixed messages only. The player search
 * checks its region and city the same way.
 */
export function areaText(field: string, raw: string | null, issues: FieldIssue[]): string | null {
	if (raw === null) return null;
	const text = raw.trim();
	if (!text) {
		issues.push({ field, code: 'blank', message: 'Enter the area, or leave it out.' });
	} else if (text.length > RANKING_AREA_MAX_LENGTH) {
		issues.push({
			field,
			code: 'too_long',
			message: `Enter at most ${RANKING_AREA_MAX_LENGTH} characters.`
		});
	}
	return text || null;
}

function integer(
	field: string,
	raw: string,
	min: number,
	issues: FieldIssue[]
): number | undefined {
	if (!/^[+-]?\d+$/.test(raw.trim())) {
		issues.push({
			field,
			code: 'int_parsing',
			message: 'Input should be a valid integer, unable to parse string as an integer'
		});
		return undefined;
	}
	const value = Number(raw);
	if (value < min) {
		issues.push({
			field,
			code: 'greater_than_equal',
			message: `Input should be greater than or equal to ${min}`
		});
		return undefined;
	}
	return value;
}

function rankingFormat(params: URLSearchParams, issues: FieldIssue[]): OfficialRatingFormat {
	const format = params.get('rating_format');
	if (format === null) {
		issues.push({ field: 'query.rating_format', code: 'missing', message: 'Field required' });
	} else if (!(RANKING_FORMATS as readonly string[]).includes(format)) {
		issues.push({
			field: 'query.rating_format',
			code: 'invalid_choice',
			message: "Input should be 'singles' or 'doubles'"
		});
	}
	return format as OfficialRatingFormat;
}

/** `ClubRankingQuery` in `apps/ratings/schemas.py`: no area. */
export function clubRankingQuery(params: URLSearchParams): Parsed<ClubRankingQuery> {
	const issues: FieldIssue[] = [];
	const format = rankingFormat(params, issues);
	const page = rankingWindow(params, issues);
	return issues.length > 0 ? { ok: false, issues } : { ok: true, value: { format, ...page } };
}

/** `RankingQuery` in `apps/ratings/schemas.py`, with its validators. */
export function rankingQuery(params: URLSearchParams): Parsed<RankingQuery> {
	const issues: FieldIssue[] = [];
	const format = rankingFormat(params, issues);
	const region = areaText('query.region', params.get('region'), issues);
	const city = areaText('query.city', params.get('city'), issues);
	if (city !== null && region === null) {
		issues.push({
			field: 'query.city',
			code: 'region_required',
			message: 'Give a region with the city.'
		});
	}
	const page = rankingWindow(params, issues);
	return issues.length > 0
		? { ok: false, issues }
		: { ok: true, value: { format, region, city, ...page } };
}

function rankingWindow(
	params: URLSearchParams,
	issues: FieldIssue[]
): Pick<ClubRankingQuery, 'limit' | 'offset'> {
	const rawLimit = params.get('limit');
	const limit = rawLimit === null ? undefined : integer('query.limit', rawLimit, 1, issues);
	if (limit !== undefined && limit > RANKING_PAGE_SIZE) {
		issues.push({
			field: 'query.limit',
			code: 'too_large',
			message: 'Ask for at most the page size of entries.'
		});
	}
	const rawOffset = params.get('offset');
	const offset = rawOffset === null ? 0 : integer('query.offset', rawOffset, 0, issues);
	if (offset !== undefined && offset + (limit ?? RANKING_PAGE_SIZE) > RANKING_DEPTH) {
		issues.push({
			field: 'query.offset',
			code: 'too_deep',
			message: "offset plus limit passes the ranking's depth."
		});
	}
	return { limit: limit ?? RANKING_PAGE_SIZE, offset: offset ?? 0 };
}

type Candidate = {
	code: string;
	displayName: string;
	city: string;
	region: string;
	rating: FixtureRankingRating;
};

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/**
 * The players in the store who may appear: active, still in rankings (the ranking settings
 * alone, backend ADR 0097), and an established rating in the format. The retired division
 * ranking setting is not read (ADR 0103). In an area, only those who show
 * their place and stay in area rankings. The made-up ranking players are in the store too, so
 * their profiles open with the figures the rankings show.
 */
function candidates(
	store: MockStore,
	format: OfficialRatingFormat,
	players: MockPlayer[] = store.state.players
): Candidate[] {
	return players.flatMap((player): Candidate[] => {
		const rating = store.state.ratings[player.code]?.[format];
		const { privacy } = player;
		if (!rating || !rating.established || !store.isListed(player)) return [];
		if (privacy.ranking_visibility !== 'signed_in') return [];
		const placeShown = privacy.city_region_visibility === 'signed_in';
		const inAreas = placeShown && privacy.area_ranking_visibility === 'signed_in';
		return [
			{
				code: player.code,
				displayName: player.displayName,
				city: inAreas ? player.city : '',
				region: inAreas ? player.region : '',
				rating: {
					rating: rating.rating,
					reliability: rating.reliability,
					provisional: rating.provisional
				}
			}
		];
	});
}

/**
 * One page of a ranking, as `ranking_page` builds it: ordered by rating, then reliability, then
 * OPEN Code; exactly equal ratings share a rank, counted among the players shown.
 */
function page(pool: Candidate[], { format, limit, offset }: ClubRankingQuery): ClubRankingOut {
	const sorted = pool.toSorted(
		(a, b) =>
			b.rating.rating - a.rating.rating ||
			b.rating.reliability - a.rating.reliability ||
			a.code.localeCompare(b.code)
	);
	const ranked = sorted.slice(0, RANKING_DEPTH).map((p, index, all) => {
		let first = index;
		while (first > 0 && all[first - 1].rating.rating === p.rating.rating) first--;
		return {
			rank: first + 1,
			code: p.code,
			display_name: p.displayName,
			rating: p.rating.rating,
			reliability: p.rating.reliability,
			established: true,
			provisional: p.rating.provisional,
			demonstration: true as const,
			reliability_level: reliabilityLevel(p.rating.reliability, true)
		};
	});
	const end = offset + limit;
	return {
		rating_format: format,
		demonstration: true,
		as_of: RANKING_AS_OF,
		has_more: ranked.length > end,
		entries: ranked.slice(offset, end)
	};
}

/**
 * `list_club_rankings` (backend ADR 0175): the club's listed members who are in rankings. An area has
 * no part in it, so there is no smallest number of players.
 */
export const clubRankingPage = (
	store: MockStore,
	club: string,
	query: ClubRankingQuery
): ClubRankingOut => page(candidates(store, query.format, listedMembers(store, club)), query);

/** `list_rankings`. An area with fewer than `RANKING_AREA_MINIMUM` players lists no one. */
export function rankingPage(store: MockStore, query: RankingQuery): RankingOut {
	let pool = candidates(store, query.format);
	if (query.region !== null) {
		const { region, city } = query;
		pool = pool.filter(
			(p) => p.region !== '' && same(p.region, region) && (city === null || same(p.city, city))
		);
	}
	const tooSmall = query.region !== null && pool.length < RANKING_AREA_MINIMUM;
	return {
		...page(tooSmall ? [] : pool, query),
		region: query.region,
		city: query.city,
		area_too_small: tooSmall
	};
}
