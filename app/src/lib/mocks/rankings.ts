import type { components } from '../api/generated/open';
import { RANKING_AS_OF, RANKING_PLAYERS, type FixtureRankingRating } from './fixtures';
import type { FieldIssue, MockStore } from './store';

type RankingOut = components['schemas']['RankingOut'];
type RatingFormat = components['schemas']['RatingFormat'];

/**
 * `list_rankings`' limits, from the backend's settings (`RANKING_PAGE_SIZE`, `RANKING_DEPTH`,
 * `RANKING_AREA_MINIMUM` in `config/settings.py`). The schema states the first two only in the
 * `limit` and `offset` descriptions ("25 by default", "100 by default"), not as numbers.
 */
export const RANKING_PAGE_SIZE = 25;
export const RANKING_DEPTH = 100;
export const RANKING_AREA_MINIMUM = 5;
export const RANKING_AREA_MAX_LENGTH = 100;

export const RANKING_FORMATS: readonly RatingFormat[] = [
	'singles',
	'doubles',
	'mixed_doubles',
	'doubles_men',
	'doubles_women'
];

export type RankingQuery = {
	format: RatingFormat;
	region: string | null;
	city: string | null;
	limit: number;
	offset: number;
};

/** `_area_text` in `apps/ratings/schemas.py`: stripped, with fixed messages only. */
function areaText(field: string, raw: string | null, issues: FieldIssue[]): string | null {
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

/** `RankingQuery` in `apps/ratings/schemas.py`, with its validators. */
export function rankingQuery(
	params: URLSearchParams
): { ok: true; value: RankingQuery } | { ok: false; issues: FieldIssue[] } {
	const issues: FieldIssue[] = [];
	const format = params.get('rating_format');
	if (format === null) {
		issues.push({ field: 'query.rating_format', code: 'missing', message: 'Field required' });
	} else if (!(RANKING_FORMATS as readonly string[]).includes(format)) {
		issues.push({
			field: 'query.rating_format',
			code: 'enum',
			message: `Input should be ${RANKING_FORMATS.map((f) => `'${f}'`).join(', ')}`
		});
	}
	const region = areaText('query.region', params.get('region'), issues);
	const city = areaText('query.city', params.get('city'), issues);
	if (city !== null && region === null) {
		issues.push({
			field: 'query.city',
			code: 'region_required',
			message: 'Give a region with the city.'
		});
	}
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
	if (issues.length > 0) return { ok: false, issues };
	return {
		ok: true,
		value: {
			format: format as RatingFormat,
			region,
			city,
			limit: limit ?? RANKING_PAGE_SIZE,
			offset: offset ?? 0
		}
	};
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
 * The fixture players who may appear: active, current ratings shown to signed-in players, still in
 * rankings, and an established rating in the format. In an area, only those who show their place
 * and stay in area rankings. The made-up ranking players always may.
 */
function candidates(store: MockStore, query: RankingQuery): Candidate[] {
	const fromStore = store.state.players.flatMap((player): Candidate[] => {
		const rating = store.state.ratings[player.code]?.[query.format];
		const { privacy } = player;
		if (!rating || !rating.established || !store.isListed(player)) return [];
		if (privacy.rating_visibility !== 'signed_in' || privacy.ranking_visibility !== 'signed_in') {
			return [];
		}
		const division = query.format === 'doubles_men' || query.format === 'doubles_women';
		if (division && privacy.division_ranking_visibility !== 'signed_in') return [];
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
					importedReliability: rating.imported_reliability,
					provisional: rating.provisional
				}
			}
		];
	});
	const made = RANKING_PLAYERS.flatMap((player): Candidate[] => {
		const rating =
			query.format === 'singles'
				? player.singles
				: query.format === 'doubles'
					? player.doubles
					: undefined;
		return rating ? [{ ...player, rating }] : [];
	});
	return [...fromStore, ...made];
}

/**
 * One page of a ranking, as `ranking_page` builds it: ordered by rating, then reliability, then
 * OPEN Code; exactly equal ratings share a rank, counted among the players shown. An area with
 * fewer than `RANKING_AREA_MINIMUM` players lists no one.
 */
export function rankingPage(store: MockStore, query: RankingQuery): RankingOut {
	let pool = candidates(store, query);
	if (query.region !== null) {
		const { region, city } = query;
		pool = pool.filter(
			(p) => p.region !== '' && same(p.region, region) && (city === null || same(p.city, city))
		);
	}
	pool.sort(
		(a, b) =>
			b.rating.rating - a.rating.rating ||
			b.rating.reliability - a.rating.reliability ||
			a.code.localeCompare(b.code)
	);
	const tooSmall = query.region !== null && pool.length < RANKING_AREA_MINIMUM;
	const ranked = (tooSmall ? [] : pool).slice(0, RANKING_DEPTH).map((p, index, all) => {
		let first = index;
		while (first > 0 && all[first - 1].rating.rating === p.rating.rating) first--;
		return {
			rank: first + 1,
			code: p.code,
			display_name: p.displayName,
			rating: p.rating.rating,
			reliability: p.rating.reliability,
			imported_reliability: p.rating.importedReliability,
			established: true,
			provisional: p.rating.provisional,
			demonstration: true as const
		};
	});
	const end = query.offset + query.limit;
	return {
		rating_format: query.format,
		region: query.region,
		city: query.city,
		demonstration: true,
		as_of: RANKING_AS_OF,
		area_too_small: tooSmall,
		has_more: ranked.length > end,
		entries: ranked.slice(query.offset, end)
	};
}
