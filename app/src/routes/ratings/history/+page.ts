import { redirect } from '@sveltejs/kit';
import { resolve } from '$app/paths';
import { ROUTES } from '#lib/domain/index.js';
import { FORMAT_PARAM, myCode, parseFormat, viewerCode } from '#lib/features/players/index.js';
import type { PageLoad } from './$types';

// The rating history is part of the player's own Ratings and stats page now. Old links land there,
// keeping the format picked (frontend#408). The code is the one already known, or else a read of
// the player (it never creates one), and a player who can't be read lands on Home.
export const load: PageLoad = async ({ url }) => {
	const format = parseFormat(url.searchParams.get(FORMAT_PARAM));
	const query = format ? `?${new URLSearchParams({ [FORMAT_PARAM]: format })}` : '';
	const code = await viewerCode(myCode.code);
	const path = code ? resolve(ROUTES.playerRatings, { code }) : resolve(ROUTES.home);
	redirect(308, `${path}${query}`);
};
