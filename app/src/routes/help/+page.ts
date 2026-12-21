import { redirect } from '@sveltejs/kit';
import { resolve } from '$app/paths';
import { ROUTES } from '#lib/domain/index.js';
import { simpleView } from '#lib/features/simple-view/index.js';
import type { PageLoad } from './$types';

// Get help is a Simple page only (frontend#763). Where Simple view is not offered, or is off,
// Settings has Help and about. The root layout's guard goes first, so a signed-out visitor goes
// to sign in, then back here.
export const load: PageLoad = async ({ parent }) => {
	await parent();
	if (!simpleView.active) redirect(307, resolve(ROUTES.settings));
};
