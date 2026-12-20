import { redirect } from '@sveltejs/kit';
import { resolve } from '$app/paths';
import { ROUTES } from '#lib/domain/index.js';
import { simpleView } from '#lib/features/simple-view/index.js';
import type { PageLoad } from './$types';

// Only while Simple view is showing. Where it is not offered, or is off, Settings has the switch.
// The root layout's guard goes first, so a signed-out visitor goes to sign in, then back here.
export const load: PageLoad = async ({ parent }) => {
	await parent();
	if (!simpleView.active) redirect(307, resolve(ROUTES.settings));
};
