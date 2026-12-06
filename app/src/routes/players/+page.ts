import { requireSession } from '#lib/features/auth/index.js';
import { parsePlayersView, parseRankingAddress } from '#lib/features/rankings/index.js';
import type { PageLoad } from './$types';

// Signed-in only. The view (Search or Rankings) and the ranking's format and area are kept in the
// address, so Back, forward and a reload show the same page.
export const load: PageLoad = async ({ url }) => {
	await requireSession(url);
	return { view: parsePlayersView(url.searchParams), ...parseRankingAddress(url.searchParams) };
};
