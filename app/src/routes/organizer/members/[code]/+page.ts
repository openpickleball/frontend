import { noMembership, organizerMemberships, session } from '#lib/features/auth/index.js';
import type { PageLoad } from './$types';

// For the members of this organizer only. The load waits for the memberships, so nothing decides
// before they are known. Anyone else gets the same not found page as an unknown address, and the
// page never asks about the organizer. Display only: the backend refuses them anyway.
export const load: PageLoad = async ({ url, params }) => {
	await organizerMemberships(url);
	if (!session.isMemberOf(params.code)) noMembership();
};
