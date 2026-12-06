import { redirect } from '@sveltejs/kit';
import { resolve } from '$app/paths';
import { ROUTES } from '#lib/domain/index.js';
import type { PageLoad } from './$types';

// Home is the player's profile now. Old links and bookmarks land there.
export const load: PageLoad = () => {
	redirect(308, resolve(ROUTES.home));
};
