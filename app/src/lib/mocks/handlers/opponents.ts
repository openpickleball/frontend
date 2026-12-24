import type { components } from '../../api/generated/open';
import { openHttp as http } from '../http';
import { DELETED_PLAYER_NAME, INACTIVE_PLAYER_NAME, hiddenPlayerName } from '../player-matches';
import { unauthorized } from '../responses';
import type { MockStore } from '../store';
import { countedMatches, shown, summaryMatch } from './insights-summary';

type Schemas = components['schemas'];
type OpponentOut = Schemas['FrequentOpponentOut'];

/** `FREQUENT_OPPONENTS_MINIMUM` and `FREQUENT_OPPONENTS_LIMIT` in `apps/insights/opponents.py`. */
const MINIMUM = 3;
const LIMIT = 10;

const noMatch = (): Schemas['RecordOut'] => ({ matches_played: 0, wins: 0, losses: 0 });

const record = (code: string | null, display_name: string): OpponentOut => ({
	opponent: { code, display_name },
	overall: noMatch(),
	singles: noMatch(),
	doubles: noMatch(),
	last_met_on: null
});

function add(item: OpponentOut, format: Schemas['MatchFormat'], result: Schemas['MatchResult']) {
	for (const counts of [item.overall, item[format]]) {
		counts.matches_played += 1;
		if (result === 'win') counts.wins += 1;
		if (result === 'loss') counts.losses += 1;
	}
}

/** `opponent_records`: the named opponents, most met first, and the merged item of hidden ones. */
function opponentRecords(store: MockStore, code: string | undefined) {
	const named = new Map<string, OpponentOut>();
	const merged = record(null, DELETED_PLAYER_NAME);
	for (const side of countedMatches(store, code)) {
		const { format, playedOn } = side.match;
		const { result } = summaryMatch(side);
		let anyHidden = false;
		for (const other of side.others) {
			const player = store.playerByCode(other);
			if (!player || !store.isListed(player)) {
				anyHidden = true;
				// "Deleted player" only while every one of them is.
				if (hiddenPlayerName(player) !== DELETED_PLAYER_NAME) {
					merged.opponent.display_name = INACTIVE_PLAYER_NAME;
				}
				continue;
			}
			const item = named.get(other) ?? record(other, player.displayName);
			add(item, format, result);
			// The matches come in the order played, so the last one is the newest.
			item.last_met_on = playedOn;
			named.set(other, item);
		}
		// By match, so that one with two hidden opponents counts once.
		if (anyHidden) add(merged, format, result);
	}
	const byMost = [...named].sort(
		([codeA, a], [codeB, b]) =>
			b.overall.matches_played - a.overall.matches_played ||
			b.last_met_on!.localeCompare(a.last_met_on!) ||
			codeA.localeCompare(codeB)
	);
	return { named: byMost.map(([, item]) => item), merged };
}

/** `frequent_opponents`: hidden opponents count toward the state only once their item is listed. */
function frequentOpponents(
	store: MockStore,
	code: string | undefined
): Schemas['FrequentOpponentsOut'] {
	const { named, merged } = opponentRecords(store, code);
	const often = (item: OpponentOut) => item.overall.matches_played >= MINIMUM;
	const last = [merged].filter(often);
	const met = [...named, ...last].map((item) => item.overall.matches_played);
	return {
		...shown(Math.max(0, ...met), MINIMUM),
		opponents: [...named.filter(often).slice(0, LIMIT), ...last]
	};
}

/**
 * `GET me/insights/opponents`, after `get_my_frequent_opponents` in the backend (backend#783): the
 * opponents the signed-in account's player met most, singles and doubles together. A match counts
 * as in `player-stats.ts`, so the figures are those of the head-to-head. Placed after the OPEN
 * handlers, so their gates run first.
 */
export function createOpponentsHandlers(store: MockStore) {
	return [
		http.get('/api/v1/me/insights/opponents', ({ response }) => {
			const account = store.currentAccount();
			if (!account) return response.untyped(unauthorized());
			return response(200).json(
				frequentOpponents(store, store.playerOfAccount(account.email)?.code),
				{ headers: { 'Cache-Control': 'no-store' } }
			);
		})
	];
}
