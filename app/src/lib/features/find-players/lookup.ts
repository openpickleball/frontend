/**
 * Finding a player by their whole OPEN code, for the Players page and the record form.
 *
 * `lookupPlayer` reads the player's profile with `fetchPlayerProfile` and answers a
 * `SearchResult`, like a name search: the one player, or no players on a 404 or for a blank
 * name. It never throws, except for a cancelled lookup, so the caller can tell "stale" from
 * "failed".
 *
 * It is kept apart from `search.ts` because it imports players, which imports record-match,
 * which imports this feature. See the note in `index.ts`.
 */
import { AGREEMENTS_REQUIRED, isAppError } from '#lib/api/index.js';
import { parsePlayerCode, type PlayerCode } from '#lib/domain/index.js';
import { fetchPlayerProfile } from '#lib/features/players/index.js';
import type { PlayerHit, SearchOptions, SearchResult } from './search.js';

export async function lookupPlayer(
	code: PlayerCode,
	options: SearchOptions = {}
): Promise<SearchResult> {
	const { signal, ...rest } = options;
	signal?.throwIfAborted();
	let profile;
	try {
		profile = await fetchPlayerProfile(code, rest);
	} catch (cause) {
		signal?.throwIfAborted();
		if (!isAppError(cause)) return { ok: false, kind: 'other', retryAfter: null };
		if (cause.status === 429) {
			return { ok: false, kind: 'throttled', retryAfter: cause.retryAfter ?? null };
		}
		// The agreements hold (backend ADR 0082), as a name search reports it.
		if (cause.status === 403 && cause.code === AGREEMENTS_REQUIRED) {
			return { ok: false, kind: 'held', retryAfter: null };
		}
		const kind =
			cause.status === 401 ? 'signed-out' : cause.kind === 'network' ? 'offline' : 'other';
		return { ok: false, kind, retryAfter: null };
	}
	// The profile request can't be cancelled, so a late answer is dropped here.
	signal?.throwIfAborted();
	// A player with no name to show is left out, as the name search leaves them out.
	if (profile === null || profile.displayName.trim() === '') return { ok: true, items: [] };
	const sent = parsePlayerCode(profile.code);
	// The profile has a place but no ratings, and no extra request is made for them.
	const hit: PlayerHit = { code: sent.ok ? sent.value : code, name: profile.displayName };
	if (profile.city) hit.city = profile.city;
	if (profile.region) hit.region = profile.region;
	return { ok: true, items: [hit] };
}
