import { requireSession } from '#lib/features/auth/index.js';
import { FORMAT_PARAM } from '#lib/features/players/index.js';
import type { PageLoad } from './$types';

// The format pick of the Insights page the player came from, kept for the way back. Signed-in
// players only: the backend is what enforces it.
export const load: PageLoad = async ({ url }) => {
	await requireSession(url);
	return { format: url.searchParams.get(FORMAT_PARAM) };
};
