import { redirect } from '@sveltejs/kit';
import { resolve } from '$app/paths';
import { ROUTES } from '#lib/domain/index.js';
import { FORMAT_PARAM, parseFormat } from '#lib/features/players/index.js';
import type { PageLoad } from './$types';

// Ratings and stats is Insights now. Old links land there, keeping the format picked
// (frontend#485).
export const load: PageLoad = ({ params, url }) => {
	const format = parseFormat(url.searchParams.get(FORMAT_PARAM));
	const query = format ? `?${new URLSearchParams({ [FORMAT_PARAM]: format })}` : '';
	redirect(308, `${resolve(ROUTES.playerInsights, { code: params.code })}${query}`);
};
