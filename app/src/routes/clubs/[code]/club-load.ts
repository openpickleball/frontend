import { noMembership, organizerMemberships, session } from '#lib/features/auth/index.js';

/**
 * The load of every page of a club: for its admins only. It waits for the clubs, so nothing decides
 * before they are known. Anyone else gets the same not found page as an unknown address, and the page
 * never asks about the club. Display only: the backend refuses them anyway.
 */
export async function load({ url, params }: { url: URL; params: { code: string } }): Promise<void> {
	await organizerMemberships(url);
	if (!session.isAdminOfClub(params.code)) noMembership();
}
