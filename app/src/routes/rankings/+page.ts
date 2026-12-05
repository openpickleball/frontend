import { requireSession } from '#lib/features/auth/index.js';
import { parseRankingAddress } from '#lib/features/rankings/index.js';
import type { PageLoad } from './$types';

// Signed-in only, like /players. The format and area picked are kept in the address, so a reload
// and Back from a player's profile show the same ranking.
export const load: PageLoad = async ({ url }) => {
	await requireSession(url);
	return parseRankingAddress(url.searchParams);
};
