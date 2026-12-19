import { noMembership, organizerMemberships, session } from '#lib/features/auth/index.js';
import { pageFromSearch } from '#lib/features/organizer/index.js';
import type { PageLoad } from './$types';

// For organizer members and club admins. The load waits for both lists, so nothing decides before
// they are known. Anyone else gets the same not found page as an unknown address, and the page
// never asks for the Event operations. Display only: the backend refuses them anyway.
export const load: PageLoad = async ({ url }) => {
	await organizerMemberships(url);
	if (!session.canOrganize) noMembership();
	return { page: pageFromSearch(url.searchParams) };
};
