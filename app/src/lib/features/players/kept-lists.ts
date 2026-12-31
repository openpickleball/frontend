import { session } from '#lib/features/auth/index.js';
import { mySettingsSaves } from './services.js';

/**
 * The lists of players that the player left, a ranking, the players of a place or the members of a
 * club, so Back and Forward show the same rows with no new read (frontend#861, frontend#1000,
 * frontend#993). They are in memory only, because the rows hold other players' names: a reload or a
 * closed tab forgets them. The history entry holds only the key.
 *
 * Each one carries a stamp (`listStamp`). It is given back only for the same stamp, so another
 * account never gets it, and a player who left rankings or search on Profile visibility, or
 * joined or left a club, does not come back to their old row.
 */
const kept = new Map<string, { stamp: string; list: unknown }>();

let keys = 0;

/** A key for one history entry. The time keeps a key from before a reload from naming a new list. */
export const newListKey = (): string => `${Date.now()}-${++keys}`;

/**
 * The account, and how many times it saved its settings or changed a club it is in here. Null while
 * nobody is signed in.
 */
export const listStamp = (): string | null =>
	session.isSignedIn && !session.signOutPending ? `${mySettingsSaves()} ${session.email}` : null;

export function keepList(key: string, stamp: string, list: unknown): void {
	kept.set(key, { stamp, list });
}

/** The list kept under this key, or null when there is none for this stamp. The page says its type. */
export function recallList<T>(key: string, stamp: string | null): T | null {
	const found = kept.get(key);
	return found && found.stamp === stamp ? (found.list as T) : null;
}

/** Forget every kept list. The root layout calls it on a sign out and for another account. */
export function forgetKeptLists(): void {
	kept.clear();
}
