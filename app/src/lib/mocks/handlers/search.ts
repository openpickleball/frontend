import { openHttp as http } from '../http';
import { agreementsRequired, throttled, unauthorized, validationError } from '../responses';
import { areaText } from '../rankings';
import type { FieldIssue, MockPlayer, MockStore } from '../store';

/**
 * `GET /api/v1/players/search`, after `apps/players/api.py` in the backend:
 *
 * - signed-in accounts only (a 401 before anything else, so before the throttle),
 * - `q` is stripped, then 3 to 64 characters with no control characters; `limit` is 1 to 20,
 * - a name matches when it starts with `q`, or a word after a space or hyphen does, in any case,
 * - names that start with `q` come first, then by name, then by OPEN code,
 * - players whose account is inactive never appear, nor do players whose `search_visibility` is
 *   private, the viewer included,
 * - each result has the city and region as the profile shows them to the viewer, and the current
 *   ratings as the rating lookup does: singles and doubles for another player, with no setting
 *   (backend ADR 0097), and every format for the viewer's own result,
 * - 30 searches a minute for each account, then a 429 with `Retry-After`,
 * - with a `region`, and a `city` in it if you like, `q` is optional. Both match the whole place in
 *   any case, and only a player who shows their city and region is found, the viewer's own included,
 * - a search with a region has pages (`offset`, `has_more`) down to 200 players, and a limit of its
 *   own: 100 a UTC day for each account. A refused region counts too.
 *
 * A 422 never repeats the search text. Kept apart from `open.ts`: only `all` mode serves it,
 * because the real backend has this endpoint.
 */
export const SEARCH_PER_MINUTE = 30;
export const PLACE_SEARCH_PER_DAY = 100;
/** The most players a search with a region reaches, over all its pages. */
const SEARCH_DEPTH = 200;
const DAY = 86_400_000;
const MIN_QUERY = 3;
const MAX_QUERY = 64;
const MAX_LIMIT = 20;
const DEFAULT_LIMIT = 10;
/** The rating formats a search result shows for another player. */
const PUBLIC_FORMATS = ['singles', 'doubles'];

export type SearchOptions = {
	/** Searches allowed in a minute. */
	perMinute?: number;
	/** Searches with a region allowed in a UTC day. */
	perPlaceDay?: number;
	/** The clock, in milliseconds. */
	now?: () => number;
};

// eslint-disable-next-line no-control-regex
const CONTROL = /[\u0000-\u001f\u007f-\u009f]/;

type Query = {
	q: string | null;
	region: string | null;
	city: string | null;
	offset: number;
	limit: number;
};

function readQuery(params: URLSearchParams): { query: Query; found: FieldIssue[] } {
	const found: FieldIssue[] = [];
	const region = areaText('query.region', params.get('region'), found);
	const city = areaText('query.city', params.get('city'), found);
	// A refused region has its own error, so nothing else says that it is missing.
	const noRegion = params.get('region') === null;
	if (city !== null && noRegion) {
		found.push({
			field: 'query.city',
			code: 'region_required',
			message: 'Give a region with the city.'
		});
	}
	const q = params.get('q')?.trim() ?? null;
	if (q === null) {
		if (noRegion) found.push({ field: 'query.q', code: 'missing', message: 'Field required' });
	} else if (CONTROL.test(q)) {
		found.push({
			field: 'query.q',
			code: 'invalid_characters',
			message: 'The search text has a character not allowed.'
		});
	} else if (q.length < MIN_QUERY) {
		found.push({
			field: 'query.q',
			code: 'too_short',
			message: `Enter at least ${MIN_QUERY} characters to search.`
		});
	} else if (q.length > MAX_QUERY) {
		found.push({
			field: 'query.q',
			code: 'too_long',
			message: `Enter at most ${MAX_QUERY} characters to search.`
		});
	}
	const limit = params.get('limit');
	if (limit !== null) {
		if (!/^\d+$/.test(limit)) {
			found.push({
				field: 'query.limit',
				code: 'int_parsing',
				message: 'Input should be a valid integer'
			});
		} else if (Number(limit) < 1) {
			found.push({
				field: 'query.limit',
				code: 'greater_than_equal',
				message: 'Input should be greater than or equal to 1'
			});
		} else if (Number(limit) > MAX_LIMIT) {
			found.push({
				field: 'query.limit',
				code: 'less_than_equal',
				message: `Input should be less than or equal to ${MAX_LIMIT}`
			});
		}
	}
	const rawOffset = params.get('offset') ?? '0';
	const offset = Number(rawOffset);
	if (!/^\d+$/.test(rawOffset)) {
		found.push({
			field: 'query.offset',
			code: 'int_parsing',
			message: 'Input should be a valid integer'
		});
	} else if (offset > 0 && noRegion) {
		found.push({
			field: 'query.offset',
			code: 'region_required',
			message: 'Give a region to skip players.'
		});
	} else if (offset >= SEARCH_DEPTH) {
		found.push({
			field: 'query.offset',
			code: 'too_deep',
			message: 'offset passes the last player a search reaches.'
		});
	}
	return { query: { q, region, city, offset, limit: Number(limit ?? DEFAULT_LIMIT) }, found };
}

/** Does the name start with `q`, or a word after a space or hyphen? Both sides in upper case. */
function matches(name: string, q: string): boolean {
	if (name.startsWith(q)) return true;
	for (let i = 1; i < name.length; i++) {
		if ((name[i - 1] === ' ' || name[i - 1] === '-') && name.startsWith(q, i)) return true;
	}
	return false;
}

export function createSearchHandlers(store: MockStore, options: SearchOptions = {}) {
	const perMinute = options.perMinute ?? SEARCH_PER_MINUTE;
	const perPlaceDay = options.perPlaceDay ?? PLACE_SEARCH_PER_DAY;
	const now = options.now ?? Date.now;
	/** Each account has its own minute, and its own day of searches with a region. */
	const windows = new Map<string, { start: number; used: number }>();
	const placeDays = new Map<string, { start: number; used: number }>();

	const refuse = (until: number, at: number) => {
		const refused = throttled();
		refused.headers.set('Retry-After', String(Math.max(1, Math.ceil((until - at) / 1000))));
		return refused;
	};

	return [
		http.get('/api/v1/players/search', ({ request, response }) => {
			const account = store.currentAccount();
			if (!account) return response.untyped(unauthorized());
			// The agreements hold refuses the search too (backend ADR 0082).
			if (store.agreementsPendingNow()) return response.untyped(agreementsRequired());

			const at = now();
			let slot = windows.get(account.email);
			if (!slot || at - slot.start >= 60_000) {
				slot = { start: at, used: 0 };
				windows.set(account.email, slot);
			}
			if (slot.used >= perMinute) return response.untyped(refuse(slot.start + 60_000, at));
			slot.used += 1;

			const params = new URL(request.url).searchParams;
			if (params.has('region')) {
				const today = Math.floor(at / DAY) * DAY;
				let day = placeDays.get(account.email);
				if (day?.start !== today) {
					day = { start: today, used: 0 };
					placeDays.set(account.email, day);
				}
				if (day.used >= perPlaceDay) return response.untyped(refuse(today + DAY, at));
				day.used += 1;
			}

			const { query, found: problems } = readQuery(params);
			if (problems.length > 0) return response.untyped(validationError(problems));
			const { q, region, city, offset, limit } = query;

			const wanted = q?.toUpperCase() ?? '';
			const starts = (name: string) => name.toUpperCase().startsWith(wanted);
			const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();
			const inPlace = (p: MockPlayer) =>
				region === null ||
				(same(p.region, region) &&
					(city === null || same(p.city, city)) &&
					p.privacy.city_region_visibility === 'signed_in' &&
					p.birthYear !== null &&
					p.birthMonth !== null);
			const active = new Set(store.state.accounts.filter((a) => a.active).map((a) => a.email));
			const matched = store.state.players
				.filter((p) => p.accountEmail !== null && active.has(p.accountEmail))
				.filter((p) => p.privacy.search_visibility === 'signed_in')
				.filter((p) => q === null || matches(p.displayName.toUpperCase(), wanted))
				.filter(inPlace)
				.sort(
					(a, b) =>
						Number(starts(b.displayName)) - Number(starts(a.displayName)) ||
						a.displayName.localeCompare(b.displayName) ||
						a.code.localeCompare(b.code)
				);
			const reached = region === null ? matched : matched.slice(0, SEARCH_DEPTH);
			const items = reached.slice(offset, offset + limit).map((p) => {
				const profile = store.publicProfile(p.code, account.email);
				const ratings = store.ratingsFor(p.code, account.email)?.ratings ?? {};
				const own = p.accountEmail === account.email;
				return {
					code: p.code,
					display_name: p.displayName,
					city: profile?.city ?? null,
					region: profile?.region ?? null,
					ratings: own
						? ratings
						: Object.fromEntries(
								Object.entries(ratings).filter(([format]) => PUBLIC_FORMATS.includes(format))
							)
				};
			});
			// Only a search with a region says whether there are more. A search by name has null.
			const more = region === null ? null : reached.length > offset + limit;
			return response(200).json({ items, has_more: more });
		})
	];
}
