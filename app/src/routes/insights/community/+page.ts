import { requireSession } from '#lib/features/auth/index.js';
import { FORMAT_PARAM } from '#lib/features/players/index.js';
import type { PageLoad } from './$types';

// The format pick, which the page opens on and keeps for the way back to Insights. Signed-in
// players only: the backend is what enforces it.
export const load: PageLoad = async ({ url }) => {
	await requireSession(url);
	return { format: url.searchParams.get(FORMAT_PARAM) };
};
