import {
	noClub,
	noMembership,
	organizerMemberships,
	session,
	settledClubs
} from '#lib/features/auth/index.js';
import { pageFromSearch } from '#lib/features/organizer/index.js';
import type { PageLoad } from './$types';

// For organizer members and club admins. A member's page never waits for the clubs: their section
// says how far they are. Without a membership the clubs decide, so the load waits for them. Anyone
// known to have neither gets the same not found page as an unknown address, and the page never asks
// for the Event operations. Display only: the backend refuses them anyway.
export const load: PageLoad = async ({ url }) => {
	const memberships = await organizerMemberships(url);
	const clubs = settledClubs();
	if (memberships.length === 0) await clubs;
	if (!session.canOrganize) refuseUnlessUnread();
	return { page: pageFromSearch(url.searchParams) };
};

/** A failed read of the clubs is not "no clubs": the page opens, and their section says so. */
function refuseUnlessUnread(): void {
	if (session.organizers === null || session.clubs !== null) noMembership();
	if (session.clubsHeld || !session.clubsFailed) noClub();
}
