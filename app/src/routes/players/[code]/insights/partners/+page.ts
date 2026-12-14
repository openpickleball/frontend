import { isPreview } from '#lib/features/players/index.js';
import { requireSession } from '#lib/features/auth/index.js';
import type { PageLoad } from './$types';

// Signed-in players only, like the profile.
export const load: PageLoad = async ({ url }) => {
	await requireSession(url);
	return { preview: isPreview(url) };
};
