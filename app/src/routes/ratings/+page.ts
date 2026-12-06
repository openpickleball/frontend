import { redirect } from '@sveltejs/kit';
import { resolve } from '$app/paths';
import { ROUTES } from '#lib/domain/index.js';
import { FORMAT_PARAM } from '#lib/features/players/index.js';
import type { PageLoad } from './$types';

// The ratings are on Home now. Old links land there, keeping the format picked (frontend#408).
export const load: PageLoad = ({ url }) => {
	const format = url.searchParams.get(FORMAT_PARAM);
	const query = format ? `?${new URLSearchParams({ [FORMAT_PARAM]: format })}` : '';
	redirect(308, `${resolve(ROUTES.home)}${query}`);
};
