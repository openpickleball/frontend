import { redirect } from '@sveltejs/kit';
import { resolve } from '$app/paths';
import { ROUTES } from '#lib/domain/index.js';
import { playersAddress } from '#lib/features/rankings/index.js';
import type { PageLoad } from './$types';

// Rankings is a view of Players now. Old links land on it, keeping the format and area picked.
export const load: PageLoad = ({ url }) => {
	redirect(308, `${resolve(ROUTES.players)}${playersAddress('rankings', url.searchParams)}`);
};
