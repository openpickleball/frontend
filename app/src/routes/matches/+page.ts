import { requireSession } from '#lib/features/auth/index.js';
import { filterFromSearch, pageFromSearch, statesFromSearch } from '#lib/features/matches/index.js';
import type { PageLoad } from './$types';

export const load: PageLoad = async ({ url }) => {
	await requireSession(url);
	return {
		page: pageFromSearch(url.searchParams),
		show: filterFromSearch(url.searchParams),
		states: statesFromSearch(url.searchParams)
	};
};
