import { noClub, requireSession, session, settledClubs } from '#lib/features/auth/index.js';

/**
 * The load of a club's admin pages (`/manage`, `/admins` and `/organizers`): for its admins
 * only. It waits for the clubs, so nothing decides before they are known. Anyone else gets the same
 * not found page as an unknown address, and the page never asks about the club. Clubs that could not
 * be read give an error that says so. Display only: the backend refuses them anyway.
 */
export async function load({ url, params }: { url: URL; params: { code: string } }): Promise<void> {
	await requireSession(url);
	await settledClubs();
	if (!session.isAdminOfClub(params.code)) noClub();
}
