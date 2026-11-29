import { error } from '@sveltejs/kit';
import { organizerMemberships } from '#lib/features/auth/index.js';
import type { PageLoad } from './$types';

// Members only, as `/organizer`. The load waits for the memberships, so nothing decides before
// they are known. Anyone else gets the same not found page as an unknown address, and the page
// never asks for the disputes list. Display only: the backend refuses a settle to anyone else.
export const load: PageLoad = async ({ url }) => {
	const memberships = await organizerMemberships(url);
	if (memberships.length === 0) error(404, 'Not Found');
};
