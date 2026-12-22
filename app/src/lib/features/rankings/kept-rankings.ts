import type { RankingArea, RankingEntry, RankingFormat } from './rankings.js';

/** A ranking as the player left it: its pick and every row loaded so far. */
export type KeptRanking = {
	format: RankingFormat;
	area: RankingArea;
	entries: RankingEntry[];
	areaTooSmall: boolean;
	demonstration: boolean;
	hasMore: boolean;
};

/**
 * The rankings the player left, so Back and Forward show the same rows with no new read
 * (frontend#861). They are in memory only, because the rows hold other players' names: a reload
 * or a closed tab forgets them. The history entry holds only the key.
 *
 * Each one carries a `stamp`: the account it was read for, and how many times that account saved
 * its settings here. It is given back only for the same stamp, so another account never gets it,
 * and a player who left rankings on Profile visibility does not come back to their old row.
 */
const kept = new Map<string, { stamp: string; ranking: KeptRanking }>();

let keys = 0;

/** A key for one history entry. The time keeps a key from before a reload from naming a new list. */
export const newRankingKey = (): string => `${Date.now()}-${++keys}`;

export function keepRanking(key: string, stamp: string, ranking: KeptRanking): void {
	kept.set(key, { stamp, ranking });
}

/** The ranking kept under this key, or null when there is none for this stamp. */
export function recallRanking(key: string, stamp: string | null): KeptRanking | null {
	const found = kept.get(key);
	return found && found.stamp === stamp ? found.ranking : null;
}

/** Forget every kept ranking. The root layout calls it on a sign out and for another account. */
export function forgetRankings(): void {
	kept.clear();
}
