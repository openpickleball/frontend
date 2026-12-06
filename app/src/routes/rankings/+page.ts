import { redirect } from '@sveltejs/kit';
import { resolve } from '$app/paths';
import { ROUTES } from '#lib/domain/index.js';
import { parseRankingAddress, rankingAddress } from '#lib/features/rankings/index.js';
import type { PageLoad } from './$types';

// Rankings is part of Players now. Old links land on it, keeping the format and area picked.
export const load: PageLoad = ({ url }) => {
	const { format, area } = parseRankingAddress(url.searchParams);
	redirect(308, `${resolve(ROUTES.players)}${rankingAddress(format, area)}`);
};
