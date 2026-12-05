/**
 * Rankings, read from `GET /api/v1/rankings` (`list_rankings`, backend#436). The backend ranks the
 * players and leaves out everyone who left rankings. The app only shows the list in the order it
 * sends, with the rank it sends: it never sorts, counts or ranks.
 */
import { api as appApi, unwrap, type ApiOption, type OpenComponents } from '#lib/api/index.js';
import { parsePlayerCode, type PlayerCode } from '#lib/domain/index.js';

type RatingFormat = OpenComponents['schemas']['RatingFormat'];
type RankingOut = OpenComponents['schemas']['RankingOut'];

/** The backend's page size: 25 entries. */
export const PAGE_SIZE = 25;
/** No ranking lists more than this many players. */
export const DEPTH = 100;

/** Where the ranking is drawn from: everywhere, a region, or a city in a region. */
export type RankingArea = { region: string; city?: string } | null;

export type RankingEntry = {
	/** Equal ratings share a rank, as the backend sends it. */
	rank: number;
	code: PlayerCode;
	name: string;
	/** The rating as the engine gave it. */
	rating: number;
	/** 0 to 100. */
	reliability: number;
	/** The rating holds live updates not yet replayed, so it can change. */
	provisional: boolean;
};

export type RankingPage = {
	entries: RankingEntry[];
	/** How many entries the backend sent, shown or not: the next page's offset adds it. */
	received: number;
	/** More entries follow, within the ranking's depth. */
	hasMore: boolean;
	/** The area has too few players to list anyone. */
	areaTooSmall: boolean;
	/** The date of the latest replay, `YYYY-MM-DD`, or null before any. */
	asOf: string | null;
};

/** "3 December 2026" from the backend's `YYYY-MM-DD`, or null when it is not a date. */
export function formatAsOf(value: string): string | null {
	const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
	if (!match) return null;
	const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
	// A date that rolled over (the 40th of the 13th month) is not a date.
	if (date.toISOString().slice(0, 10) !== value) return null;
	return date.toLocaleDateString('en-GB', {
		day: 'numeric',
		month: 'long',
		year: 'numeric',
		timeZone: 'UTC'
	});
}

export function toRankingPage(dto: RankingOut): RankingPage {
	const entries: RankingEntry[] = [];
	for (const item of dto.entries) {
		const code = parsePlayerCode(item.code);
		// A code or name that does not parse is skipped, like a search result.
		if (!code.ok || item.display_name.trim() === '') continue;
		entries.push({
			rank: item.rank,
			code: code.value,
			name: item.display_name,
			rating: item.rating,
			reliability: item.reliability,
			provisional: item.provisional
		});
	}
	return {
		entries,
		received: dto.entries.length,
		hasMore: dto.has_more,
		areaTooSmall: dto.area_too_small,
		asOf: dto.as_of
	};
}

/**
 * One page of the ranking in `format`, `offset` entries in. A city needs its region, so the area
 * always carries one. Throws an `AppError` on any failure (401 and 429 included).
 */
export async function fetchRankings(
	format: RatingFormat,
	area: RankingArea,
	offset = 0,
	{ api = appApi, signal }: ApiOption & { signal?: AbortSignal } = {}
): Promise<RankingPage> {
	const dto = await unwrap(
		api.open.GET('/api/v1/rankings', {
			params: {
				query: {
					rating_format: format,
					...(area ? { region: area.region } : {}),
					...(area?.city ? { city: area.city } : {}),
					limit: PAGE_SIZE,
					offset
				}
			},
			signal
		})
	);
	return toRankingPage(dto);
}
