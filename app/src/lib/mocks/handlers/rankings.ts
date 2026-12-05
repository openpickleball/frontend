import { ALPHABET, buildCode } from '../../domain/codes';
import { openHttp as http } from '../http';
import { unauthorized, validationError } from '../responses';
import type { FieldIssue, MockStore } from '../store';

/**
 * `GET /api/v1/rankings`, after `list_rankings` in the backend (backend#436):
 *
 * - established ratings in one format, best first. Equal ratings share a rank (1, 2, 2, 4), and
 *   ranks count only the players shown. There is no total count.
 * - a region (and a city in it) narrows the list to players who show their city and region.
 *   A city needs a region. An area with fewer than 5 players lists nobody (`area_too_small`).
 * - a player who left rankings (`ranking_visibility`, `area_ranking_visibility` for an area,
 *   `division_ranking_visibility` for men's and women's doubles), or who hides current ratings,
 *   is left out. Players aged 13 to 17 never appear.
 * - page size 1 to 25 (25 by default), depth 100.
 *
 * Besides the signed-in fixture players, a pool of made-up players fills the lists. Kept apart
 * from `open.ts`, like search. The pool is invented: no real player data.
 */

const DEPTH = 100;
const PAGE_SIZE = 25;
const MIN_AREA = 5;
const AS_OF = '2026-12-03';
const FORMATS = ['singles', 'doubles', 'mixed_doubles', 'doubles_men', 'doubles_women'] as const;
type Format = (typeof FORMATS)[number];

type Row = {
	code: string;
	name: string;
	rating: number;
	reliability: number;
	provisional: boolean;
	region: string;
	city: string;
};

const NAMES = [
	'Maple Ridge',
	'Juniper Vale',
	'Sage Holloway',
	'Wren Calloway',
	'Rowan Pike',
	'Linden Marsh',
	'Aspen Thorne',
	'Briar Fenwick',
	'Hazel Dunmore',
	'Cedar Lowell',
	'Elm Whitcombe',
	'Fern Aldous',
	'Ivy Prescott',
	'Birch Tolliver',
	'Clover Ashby',
	'Heath Marlowe',
	'Laurel Quince',
	'Moss Garrity',
	'Poppy Stanhope',
	'Reed Winslow',
	'Thistle Boone',
	'Willow Crane',
	'Yarrow Pell',
	'Alder Finch'
];
const PLACES = [
	['Quenmarch', 'Zorvale'],
	['Quenmarch', 'Zorvale'],
	['Quenmarch', 'Brindlequay'],
	['North Fen', 'Oxley Mead']
] as const;

/** A made-up code: seven letters picked from the OPEN alphabet by position. */
function poolCode(index: number): string {
	let random = '';
	for (let k = 0; k < 7; k += 1) random += ALPHABET[(index * 7 + k * 3 + 5) % ALPHABET.length];
	return buildCode('player', random);
}

/** Made-up players with a rating in every format. Never the signed-in fixture players. */
const POOL: Record<Format, Row[]> = Object.fromEntries(
	FORMATS.map((format, f) => [
		format,
		NAMES.map((name, i) => {
			const place = PLACES[i % PLACES.length];
			return {
				code: poolCode(i),
				name,
				// Two players share a rating, to show a shared rank.
				rating: Number((4.9 - Math.floor((i + f) / 2) * 0.07 - f * 0.05).toFixed(2)),
				reliability: Math.max(40, 92 - i * 2 - f),
				provisional: i % 5 === 2,
				region: place[0],
				city: place[1]
			};
		})
	])
) as Record<Format, Row[]>;

function issues(query: URLSearchParams): FieldIssue[] {
	const found: FieldIssue[] = [];
	const issue = (field: string, code: string, message: string) =>
		found.push({ field: `query.${field}`, code, message });
	const format = query.get('rating_format');
	if (!format) issue('rating_format', 'missing', 'Field required');
	else if (!(FORMATS as readonly string[]).includes(format))
		issue('rating_format', 'enum', 'Input should be a valid rating format');
	const limit = query.get('limit');
	if (limit !== null && !(Number(limit) >= 1 && Number(limit) <= PAGE_SIZE))
		issue('limit', 'range', 'Input should be 1 to 25');
	const offset = Number(query.get('offset') ?? 0);
	if (!Number.isInteger(offset) || offset < 0 || offset + Number(limit ?? PAGE_SIZE) > DEPTH)
		issue('offset', 'range', 'The ranking is not that deep');
	if (query.get('city') && !query.get('region'))
		issue('city', 'value_error', 'A city needs a region');
	return found;
}

export function createRankingsHandlers(store: MockStore) {
	return [
		http.get('/api/v1/rankings', ({ request, response }) => {
			const account = store.currentAccount();
			if (!account) return response.untyped(unauthorized());
			const query = new URL(request.url).searchParams;
			const problems = issues(query);
			if (problems.length > 0) return response.untyped(validationError(problems));

			const format = query.get('rating_format') as Format;
			const region = query.get('region')?.trim().toLowerCase() || null;
			const city = query.get('city')?.trim().toLowerCase() || null;
			const area = region !== null;
			const limit = Number(query.get('limit') ?? PAGE_SIZE);
			const offset = Number(query.get('offset') ?? 0);

			// The fixture players who are listed, from their own privacy settings.
			const mine: Row[] = [];
			for (const player of store.state.players) {
				const rating = store.state.ratings[player.code]?.[format];
				const accountOf = store.state.accounts.find((a) => a.email === player.accountEmail);
				const p = player.privacy;
				const division = format === 'doubles_men' || format === 'doubles_women';
				if (!rating || !rating.established || !accountOf?.active) continue;
				if (p.rating_visibility !== 'signed_in' || p.ranking_visibility !== 'signed_in') continue;
				if (division && p.division_ranking_visibility !== 'signed_in') continue;
				if (
					area &&
					(p.area_ranking_visibility !== 'signed_in' || p.city_region_visibility !== 'signed_in')
				)
					continue;
				mine.push({
					code: player.code,
					name: player.displayName,
					rating: rating.rating,
					reliability: rating.reliability,
					provisional: rating.provisional,
					region: player.region,
					city: player.city
				});
			}

			const all = [...POOL[format], ...mine].filter(
				(row) =>
					!area ||
					(row.region.toLowerCase() === region &&
						(city === null || row.city.toLowerCase() === city))
			);
			const tooSmall = area && all.length < MIN_AREA;
			const ordered = tooSmall
				? []
				: all.sort(
						(a, b) =>
							b.rating - a.rating || b.reliability - a.reliability || a.code.localeCompare(b.code)
					);
			// Equal ratings share a rank, and the next rank skips (1, 2, 2, 4).
			const ranked = ordered.map((row, index) => ({
				row,
				rank: ordered.findIndex((other) => other.rating === row.rating) + 1 || index + 1
			}));
			const shown = ranked.slice(offset, offset + limit);
			return response(200).json({
				rating_format: format,
				region: query.get('region')?.trim() || null,
				city: query.get('city')?.trim() || null,
				as_of: AS_OF,
				demonstration: true as const,
				area_too_small: tooSmall,
				has_more: offset + limit < Math.min(ranked.length, DEPTH),
				entries: shown.map(({ row, rank }) => ({
					rank,
					code: row.code,
					display_name: row.name,
					rating: row.rating,
					reliability: row.reliability,
					imported_reliability: null,
					established: true,
					provisional: row.provisional,
					demonstration: true as const
				}))
			});
		})
	];
}
