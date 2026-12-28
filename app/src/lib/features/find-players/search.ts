/**
 * Finding a player by display name, for the Players page and the player slots of the record form,
 * and the players of a place, for the Players page.
 *
 * `searchPlayers` and `searchByPlace` call `GET /api/v1/players/search` and answer with a result,
 * never a throw, for every failure the caller words itself: a bad query (422), too many searches
 * (429, with the wait from `Retry-After`), a lapsed sign-in (401) and the rest. Only a cancelled
 * request throws, so the caller can tell "stale" from "failed". Names and codes in results come from
 * the backend as is.
 */
import {
	AGREEMENTS_REQUIRED,
	api,
	toAppError,
	type ApiOption,
	type OpenComponents,
	type OpenPaths
} from '#lib/api/index.js';
import type { ReliabilityLevel } from '#lib/ui/reliability-meter/index.js';
import { ALPHABET, parsePlayerCode, type PlayerCode } from '#lib/domain/index.js';

/** The shortest search the backend takes. */
export const MIN_SEARCH_LENGTH = 3;
/** The most results a search asks for. */
export const SEARCH_LIMIT = 10;

/** The most players the backend gives in one page of a search by place. */
export const PLACE_PAGE_SIZE = 20;
/** The most players the backend lists for one search by place, however many pages are asked for. */
export const PLACE_DEPTH = 200;

/** One current rating on a result row, as the backend sent it. */
export type HitRating = {
	/** `singles`, `doubles` or one of the doubles breakdown formats. */
	format: string;
	value: number;
	/** 0 to 100. */
	reliabilityLevel: ReliabilityLevel;
	demonstration: boolean;
};

/**
 * A player found by name or by OPEN code, with what a result row shows. `city` and `region` are
 * set only when the backend sent them: it leaves out a place the player hides. A search by name
 * carries the singles and doubles ratings with no setting (backend ADR 0097), and a lookup by
 * code has a place but no ratings.
 */
export type PlayerHit = {
	code: PlayerCode;
	name: string;
	city?: string;
	region?: string;
	ratings?: HitRating[];
};

/** The order a row lists formats in, as everywhere else: the main two first. */
const FORMAT_ORDER = ['doubles', 'singles', 'mixed_doubles', 'doubles_women', 'doubles_men'];

/** `held`: the agreements hold (backend ADR 0082) refused the search. */
export type SearchFailure = 'invalid' | 'throttled' | 'signed-out' | 'offline' | 'held' | 'other';

export type SearchRefusal = {
	ok: false;
	kind: SearchFailure;
	/** Seconds to wait, when the backend said so on a 429. */
	retryAfter: number | null;
};

export type SearchResult = { ok: true; items: PlayerHit[] } | SearchRefusal;

/** A region, a city in it and the start of a name. An empty city or name is not part of the search. */
export type PlaceQuery = { region: string; city: string; q: string };

export type PlaceResult =
	| {
			ok: true;
			items: PlayerHit[];
			/** How many players the backend sent, a row the app couldn't read included. */
			sent: number;
			/** The backend says that more follow. */
			hasMore: boolean;
	  }
	| SearchRefusal;

export type SearchOptions = ApiOption & {
	/** Cancels the request. A cancelled search rejects with an `AbortError`. */
	signal?: AbortSignal;
};

export type SearchFn = (query: string, options?: SearchOptions) => Promise<SearchResult>;
export type PlaceSearchFn = (
	query: PlaceQuery & { offset?: number },
	options?: SearchOptions
) => Promise<PlaceResult>;

/** `Retry-After` as whole seconds. The date form is not used by the backend, so it counts as unknown. */
export function parseRetryAfter(value: string | null): number | null {
	if (value === null || !/^\d{1,7}$/.test(value.trim())) return null;
	return Number(value.trim());
}

type SearchParams = NonNullable<OpenPaths['/api/v1/players/search']['get']['parameters']['query']>;
type SearchPage = OpenComponents['schemas']['PlayerSearchOut'];

const refusal = (kind: SearchFailure, retryAfter: number | null = null): SearchRefusal => ({
	ok: false,
	kind,
	retryAfter
});

/** One search. A refusal is an answer, and only a cancelled request throws. */
async function ask(
	query: SearchParams,
	options: SearchOptions
): Promise<{ ok: true; page: SearchPage | undefined } | SearchRefusal> {
	let result;
	try {
		result = await (options.api ?? api).open.GET('/api/v1/players/search', {
			params: { query },
			signal: options.signal
		});
	} catch (cause) {
		if (options.signal?.aborted) throw cause;
		return refusal(toAppError(cause).kind === 'network' ? 'offline' : 'other');
	}
	if (result.response.ok) return { ok: true, page: result.data };
	const status = result.response.status;
	if (status === 429) {
		return refusal('throttled', parseRetryAfter(result.response.headers.get('Retry-After')));
	}
	const code = (result.error as { code?: unknown } | undefined)?.code;
	if (status === 403 && code === AGREEMENTS_REQUIRED) return refusal('held');
	return refusal(status === 422 ? 'invalid' : status === 401 ? 'signed-out' : 'other');
}

/** The players of an answer, in its order. A row with no readable code or name is left out. */
function toHits(page: SearchPage | undefined): PlayerHit[] {
	const items: PlayerHit[] = [];
	for (const item of page?.items ?? []) {
		const code = parsePlayerCode(item.code);
		if (code.ok && item.display_name.trim() !== '') {
			const hit: PlayerHit = { code: code.value, name: item.display_name };
			if (item.city) hit.city = item.city;
			if (item.region) hit.region = item.region;
			const ratings: HitRating[] = [];
			for (const format of FORMAT_ORDER) {
				const entry = (item.ratings ?? {})[format];
				if (entry) {
					ratings.push({
						format,
						value: entry.rating,
						reliabilityLevel: entry.reliability_level,
						demonstration: entry.demonstration
					});
				}
			}
			if (ratings.length > 0) hit.ratings = ratings;
			items.push(hit);
		}
	}
	return items;
}

export const searchPlayers: SearchFn = async (query, options = {}) => {
	const text = query.trim();
	if (text.length < MIN_SEARCH_LENGTH) return refusal('invalid');
	const answer = await ask({ q: text, limit: SEARCH_LIMIT }, options);
	return answer.ok ? { ok: true, items: toHits(answer.page) } : answer;
};

/**
 * One page of the players of a region, or of a city in it, with or without a name (frontend#1000).
 * `offset` is how many players the backend sent so far. An account has 100 of these a day, so only
 * a press asks. Both places match whole and in any case, so pass them as the city list spells them.
 */
export const searchByPlace: PlaceSearchFn = async (query, options = {}) => {
	const [region, city, q] = [query.region.trim(), query.city.trim(), query.q.trim()];
	if (region === '') return refusal('invalid');
	const answer = await ask(
		{
			region,
			...(city === '' ? {} : { city }),
			...(q === '' ? {} : { q }),
			limit: PLACE_PAGE_SIZE,
			...(query.offset ? { offset: query.offset } : {})
		},
		options
	);
	if (!answer.ok) return answer;
	return {
		ok: true,
		items: toHits(answer.page),
		sent: answer.page?.items.length ?? 0,
		hasMore: answer.page?.has_more === true
	};
};

/** The longest player code without its hyphens and spaces: the P and eight characters. */
const CODE_LENGTH = 9;

/**
 * Does this text look like an OPEN code, whole or part? Then it is not searched as a name.
 *
 * It must use only characters a code has (the OPEN alphabet, hyphens and spaces), be no longer
 * than a code, and have a digit, or start with "P-" and have no space. So "P-7K3M", "P-JH" and
 * "7k3m qx9h" are codes, while "P Smith", "P-J Harvey" and "Jo3" are names.
 */
export function looksLikeCode(text: string): boolean {
	const t = text.trim().toUpperCase();
	const compact = t.replaceAll('-', '').replaceAll(' ', '');
	if (compact === '' || compact.length > CODE_LENGTH) return false;
	if ([...compact].some((char) => !ALPHABET.includes(char))) return false;
	return /\d/.test(t) || (t.startsWith('P-') && !t.includes(' '));
}
