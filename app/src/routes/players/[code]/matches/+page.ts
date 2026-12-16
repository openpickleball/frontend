import { requireSession } from '#lib/features/auth/index.js';
import { formatFromSearch, pageFromSearch, statesFromSearch } from '#lib/features/matches/index.js';
import { isPreview } from '#lib/features/players/index.js';
import type { PageLoad } from './$types';

// Your own match list, with its picks in the address as `/matches` had them. Signed-in players
// only. `preview` says the address asked for the preview, which this page does not build.
export const load: PageLoad = async ({ url }) => {
	await requireSession(url);
	return {
		page: pageFromSearch(url.searchParams),
		states: statesFromSearch(url.searchParams),
		format: formatFromSearch(url.searchParams),
		preview: isPreview(url)
	};
};
