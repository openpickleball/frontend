import { fetchMyPlayer } from './services.js';

/** Where the signed-in player plays, as the backend holds it. Empty strings when not set. */
export type OwnPlace = { region: string; city: string };

const NO_PLACE: OwnPlace = Object.freeze({ region: '', city: '' });

/**
 * The signed-in player's own region and city, for Rankings' area picker. The place `myCode`
 * already holds (`known`), so no new request, or else one read of `GET me/player`. Only reads: it
 * never creates a player. No player, or a failed read, is no place, so Rankings still lists
 * everywhere.
 */
export async function ownPlace(
	known: OwnPlace | null,
	read: typeof fetchMyPlayer = fetchMyPlayer
): Promise<OwnPlace> {
	if (known !== null) return known;
	try {
		const player = await read();
		return player === 'none' ? NO_PLACE : { region: player.region, city: player.city };
	} catch {
		return NO_PLACE;
	}
}
