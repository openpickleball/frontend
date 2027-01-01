/**
 * The clubs the signed-in player is in. In a file of its own, because Home reads them, and the rest of
 * `services.ts` would add to its first download (frontend#993).
 */
import { api as appApi, unwrap, type ApiOption, type OpenComponents } from '#lib/api/index.js';

/** One of them, with whether it is the home club. */
export type MyClub = OpenComponents['schemas']['MyClubOut'];

/** `list_my_memberships`: the clubs the player is in, the home club first. */
export async function myMemberships({ api = appApi }: ApiOption = {}): Promise<MyClub[]> {
	return unwrap(api.open.GET('/api/v1/me/clubs'));
}
