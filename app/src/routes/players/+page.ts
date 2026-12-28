import { requireSession } from '#lib/features/auth/index.js';
import { parseRankingAddress } from '#lib/features/rankings/index.js';
import type { PageLoad } from './$types';

// Signed-in only. What is typed in the search box (`?q=`) and the ranking's format and area
// (`?format=`, `?area=`) are kept in the address, so Back, forward, a reload and a shared link show
// the same page. The old `?view=rankings` is read as nothing and dropped by the page. `?by=place`
// opens the search by place. It says only that: the place and the name are never in the address.
export const load: PageLoad = async ({ url }) => {
	await requireSession(url);
	return {
		by: url.searchParams.get('by') === 'place' ? ('place' as const) : undefined,
		q: url.searchParams.get('q') ?? '',
		...parseRankingAddress(url.searchParams)
	};
};
