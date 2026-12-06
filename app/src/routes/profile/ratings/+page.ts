import { redirect } from '@sveltejs/kit';
import { resolve } from '$app/paths';
import { ROUTES } from '#lib/domain/index.js';
import type { PageLoad } from './$types';

// The ratings are on Home now. Old links land there.
export const load: PageLoad = () => {
	redirect(308, resolve(ROUTES.home));
};
