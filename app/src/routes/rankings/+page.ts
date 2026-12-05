import { requireSession } from '#lib/features/auth/index.js';
import type { PageLoad } from './$types';

// The rankings are for signed-in players: the backend refuses anyone else.
export const load: PageLoad = async ({ url }) => {
	await requireSession(url);
};
