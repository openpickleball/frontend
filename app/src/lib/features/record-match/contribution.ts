/**
 * How many of OPEN's matches the player has played in, said beside the thanks for a match that was
 * sent (frontend#913). The total the backend sends decides when it shows, so it needs no switch.
 */
import { api as appApi, unwrap, type ApiOption } from '#lib/api/index.js';
import type { PlayerCode } from '#lib/domain/index.js';
import { fetchPlayerStats } from '#lib/features/players/index.js';

/** The fewest matches in OPEN before the line shows. */
export const CONTRIBUTION_MINIMUM = 1000;

const text = (count: number) => count.toLocaleString('en-US');

/**
 * The line, or null when there is nothing to say yet. `total` is as the backend sends it, rounded
 * down, so it always has a plus. The match just sent waits for the other team, so the line says
 * that it isn't in the number.
 */
export function contributionLine(own: number, total: number | null): string | null {
	if (total === null || total < CONTRIBUTION_MINIMUM || own < 1) return null;
	return `Not counting this one, you've played in ${text(own)} of the ${text(total)}+ matches improving OPEN.`;
}

/**
 * The line for the player with this code, or null, also when a read fails: it is an extra, so it
 * never rejects. The player's stats are read only once the total is high enough.
 */
export async function readContribution(
	code: PlayerCode,
	{ api = appApi }: ApiOption = {}
): Promise<string | null> {
	try {
		const { matches_total } = await unwrap(api.open.GET('/api/v1/status/network'));
		if (matches_total.count === null || matches_total.count < CONTRIBUTION_MINIMUM) return null;
		const stats = await fetchPlayerStats(code, { api });
		// The other formats are kinds of doubles, so `doubles` already holds them.
		const own = (stats?.formats ?? [])
			.filter(({ format }) => format === 'singles' || format === 'doubles')
			.reduce((sum, { matchesPlayed }) => sum + matchesPlayed, 0);
		return contributionLine(own, matches_total.count);
	} catch {
		return null;
	}
}

/** The options of the toast after a sent match: the line under the thanks, or none. */
export function contributionToast(line: string | null) {
	if (line === null) return undefined;
	return {
		description: line,
		// Long enough to read both sentences.
		duration: 10_000,
		// At the title's size it runs off the top of a 320 x 568 phone at 200% text.
		classes: { description: 'text-sm! leading-tight!' }
	};
}
