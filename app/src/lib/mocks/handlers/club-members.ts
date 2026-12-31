import { CLUB_MATCHES_PAGE, clubMatches } from '../club-matches';
import {
	CLUB_LIMIT_MESSAGE,
	clubMembers,
	joinClub,
	leaveClub,
	myMemberships,
	readableClub
} from '../clubs';
import { openHttp as http, csrfValid } from '../http';
import { clubRankingPage, clubRankingQuery } from '../rankings';
import {
	csrfFailed,
	ninjaError,
	notFound,
	throttled,
	unauthorized,
	validationError
} from '../responses';
import type { FieldIssue, MockStore } from '../store';

/** Reads of a club's members, rankings and matches that an account has together, in a minute and in a UTC day. */
export const MEMBERS_PER_MINUTE = 30;
export const MEMBERS_PER_DAY = 300;
const MINUTE = 60_000;
const DAY = 86_400_000;
const PAGE = 20;

/** The start of a word, in any case, as in player search (`name_match_q`). */
function matches(name: string, q: string): boolean {
	const [inName, text] = [name.toLowerCase(), q.toLowerCase()];
	return inName.startsWith(text) || inName.includes(` ${text}`) || inName.includes(`-${text}`);
}

function wholeNumber(
	params: URLSearchParams,
	name: 'limit' | 'offset',
	[least, most, usual]: readonly [number, number, number],
	found: FieldIssue[]
): number {
	const raw = params.get(name) ?? String(usual);
	const field = `query.${name}`;
	if (!/^\d+$/.test(raw)) {
		found.push({ field, code: 'int_parsing', message: 'Input should be a valid integer' });
	} else if (Number(raw) < least || Number(raw) > most) {
		found.push({
			field,
			code: Number(raw) < least ? 'greater_than_equal' : 'less_than_equal',
			message: `Input should be ${least} to ${most}`
		});
	}
	return Number(raw);
}

/**
 * Who is in a club (backend `apps/players/club_api.py`): join, leave, your own clubs and a club's list
 * of members. The rules are in `../clubs`. A club's rankings (`apps/ratings/club_api.py`) and its
 * matches (`apps/matches/club_api.py`, the rules in `../club-matches`) share the list's limits, which
 * are fixed windows for each account and count every request, a refused one included, before anything
 * else is looked at.
 */
export function createClubMemberHandlers(store: MockStore) {
	const windows = new Map<string, { start: number; used: number }>();

	function guard(request: Request, cookies: Record<string, string | undefined>): Response | string {
		const account = store.currentAccount();
		if (!account) return unauthorized();
		if (!csrfValid(request, cookies, store)) return csrfFailed();
		return account.email;
	}

	/** Count the request, or the 429 with the wait. */
	function overLimit(email: string): Response | null {
		const now = Date.now();
		for (const [length, limit] of [
			[MINUTE, MEMBERS_PER_MINUTE],
			[DAY, MEMBERS_PER_DAY]
		]) {
			const start = Math.floor(now / length) * length;
			const key = `${length} ${email}`;
			const slot = windows.get(key);
			const used = (slot?.start === start ? slot.used : 0) + 1;
			if (used > limit) {
				const refused = throttled();
				refused.headers.set('Retry-After', String(Math.ceil((start + length - now) / 1000)));
				return refused;
			}
			windows.set(key, { start, used });
		}
		return null;
	}

	return [
		http.get('/api/v1/me/clubs', ({ request, cookies, response }) => {
			const email = guard(request, cookies);
			if (typeof email !== 'string') return response.untyped(email);
			return response(200).json(myMemberships(store, email));
		}),

		http.put('/api/v1/clubs/{code}/membership', ({ request, cookies, params, response }) => {
			const email = guard(request, cookies);
			if (typeof email !== 'string') return response.untyped(email);
			const result = joinClub(store, email, params.code);
			if (result.ok) return response(200).json(result.value);
			return response.untyped(
				result.kind === 'not_found' ? notFound() : ninjaError(409, 'club_limit', CLUB_LIMIT_MESSAGE)
			);
		}),

		http.delete('/api/v1/clubs/{code}/membership', ({ request, cookies, params, response }) => {
			const email = guard(request, cookies);
			if (typeof email !== 'string') return response.untyped(email);
			if (!leaveClub(store, email, params.code)) return response.untyped(notFound());
			return response(204).empty();
		}),

		http.get('/api/v1/clubs/{code}/members', ({ request, cookies, params, response }) => {
			const email = guard(request, cookies);
			if (typeof email !== 'string') return response.untyped(email);
			const refused = overLimit(email);
			if (refused) return response.untyped(refused);
			const query = new URL(request.url).searchParams;
			const found: FieldIssue[] = [];
			const q = query.get('q')?.trim() ?? null;
			// Characters, as the backend counts them, not UTF-16 units.
			const length = [...(q ?? '')].length;
			if (q !== null && (length < 3 || length > 64)) {
				found.push({
					field: 'query.q',
					code: length < 3 ? 'too_short' : 'too_long',
					message: 'Enter 3 to 64 characters to search.'
				});
			}
			const limit = wholeNumber(query, 'limit', [1, PAGE, PAGE], found);
			const offset = wholeNumber(query, 'offset', [0, Number.MAX_SAFE_INTEGER, 0], found);
			if (found.length > 0) return response.untyped(validationError(found));
			const listed = clubMembers(store, email, params.code);
			if (!listed) return response.untyped(notFound());
			const matched = listed.filter((p) => q === null || matches(p.displayName, q));
			return response(200).json({
				items: matched
					.slice(offset, offset + limit)
					.map((p) => ({ code: p.code, display_name: p.displayName })),
				count: matched.length
			});
		}),

		http.get('/api/v1/clubs/{code}/rankings', ({ request, cookies, params, response }) => {
			const email = guard(request, cookies);
			if (typeof email !== 'string') return response.untyped(email);
			const refused = overLimit(email);
			if (refused) return response.untyped(refused);
			const query = clubRankingQuery(new URL(request.url).searchParams);
			if (!query.ok) return response.untyped(validationError(query.issues));
			const club = readableClub(store, email, params.code);
			if (!club) return response.untyped(notFound());
			return response(200).json(clubRankingPage(store, club.code, query.value));
		}),

		http.get('/api/v1/clubs/{code}/matches', ({ request, cookies, params, response }) => {
			const email = guard(request, cookies);
			if (typeof email !== 'string') return response.untyped(email);
			const refused = overLimit(email);
			if (refused) return response.untyped(refused);
			const query = new URL(request.url).searchParams;
			const found: FieldIssue[] = [];
			const usual = CLUB_MATCHES_PAGE;
			const limit = wholeNumber(query, 'limit', [1, usual, usual], found);
			const offset = wholeNumber(query, 'offset', [0, Number.MAX_SAFE_INTEGER, 0], found);
			if (found.length > 0) return response.untyped(validationError(found));
			const page = clubMatches(store, email, params.code, { limit, offset });
			return page ? response(200).json(page) : response.untyped(notFound());
		})
	];
}
