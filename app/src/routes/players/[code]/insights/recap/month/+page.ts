import { FORMAT_PARAM, MONTH_PARAM, isPreview } from '#lib/features/players/index.js';
import { requireSession } from '#lib/features/auth/index.js';
import type { PageLoad } from './$types';

// The month in the address, the format to carry back to Insights, and whether it asks for the
// preview, which this page does not have. Signed-in players only, like the profile.
export const load: PageLoad = async ({ url }) => {
	await requireSession(url);
	return {
		month: url.searchParams.get(MONTH_PARAM),
		format: url.searchParams.get(FORMAT_PARAM),
		preview: isPreview(url)
	};
};
