import { fetchMyPlayer } from './services.js';

/** Where the signed-in player plays, as the backend holds it. Empty strings when not set. */
export type OwnPlace = { region: string; city: string };

const NO_PLACE: OwnPlace = Object.freeze({ region: '', city: '' });

/**
 * The signed-in player's own region and city, for Rankings' area picker and the search
 * by place on Players. The place `myCode`
 * already holds (`known`), so no new request, or else one read of `GET me/player`. Only reads: it
 * never creates a player. No player is no place. A failed read rejects with its `AppError`, so it
 * is never mistaken for no place: Rankings shows the failure and keeps the area in its address,
 * and the search by place leaves its City field empty.
 */
export async function ownPlace(
	known: OwnPlace | null,
	read: typeof fetchMyPlayer = fetchMyPlayer
): Promise<OwnPlace> {
	if (known !== null) return known;
	const player = await read();
	return player === 'none' ? NO_PLACE : { region: player.region, city: player.city };
}
