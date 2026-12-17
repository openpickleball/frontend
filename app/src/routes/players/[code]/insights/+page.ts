import { FORMAT_PARAM, RANGE_PARAM, isPreview } from '#lib/features/players/index.js';
import { requireSession } from '#lib/features/auth/index.js';
import type { PageLoad } from './$types';

// The format picked in the address (frontend#408), the chart's time range (frontend#566), and
// whether it asks for the preview (frontend#467). Signed-in players only, like the profile.
export const load: PageLoad = async ({ url }) => {
	await requireSession(url);
	return {
		format: url.searchParams.get(FORMAT_PARAM),
		range: url.searchParams.get(RANGE_PARAM),
		preview: isPreview(url)
	};
};
