import { FORMAT_PARAM, isPreview } from '#lib/features/players/index.js';
import { requireSession } from '#lib/features/auth/index.js';
import type { PageLoad } from './$types';

// The format to carry back to Insights, and whether the address asks for the preview, which this
// page does not have. Signed-in players only, like the profile.
export const load: PageLoad = async ({ url }) => {
	await requireSession(url);
	return { format: url.searchParams.get(FORMAT_PARAM), preview: isPreview(url) };
};
