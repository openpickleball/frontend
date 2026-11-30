import { normalizeCode } from '../../domain/codes';
import type { components } from '../../api/generated/open';
import { HEAD_TO_HEAD, PARTNERS, PLAYERS, type FixtureRecord, type PlayerKey } from '../fixtures';
import { openHttp as http } from '../http';
import { notFound, unauthorized } from '../responses';
import type { MockPlayer, MockStore } from '../store';

type PartnerRecordOut = components['schemas']['PartnerRecordOut'];
type RecordOut = components['schemas']['RecordOut'];

/**
 * `GET players/{code}/stats/partners` and `GET players/{code}/stats/head-to-head/{opponent_code}`,
 * after `list_player_partner_stats` and `get_player_head_to_head` in the backend (backend#416,
 * ADR 0078). Signed-in accounts only. Every hidden case gets the same 404 as an unknown code.
 * The records are fixed fixture data (`PARTNERS`, `HEAD_TO_HEAD`): recording a match changes
 * nothing. The settings and accounts come from `store.state`, so a change in the app shows here.
 *
 * Kept apart from `open.ts` and `store.ts`, which another change edits. Placed after the OPEN
 * handlers in `createHandlers`, so the `mfa_required` gate there runs first. Only `all` mode
 * serves them, because the real backend has both endpoints.
 */
export function createPlayerStatsHandlers(store: MockStore) {
	const keyOf = (player: MockPlayer): PlayerKey | undefined =>
		PLAYERS.find((p) => p.code === player.code)?.key;
	const shown = (player: MockPlayer) =>
		player.privacy.stats_visibility === 'signed_in' &&
		player.privacy.match_history_visibility === 'signed_in';
	const record = ([played, wins, losses]: FixtureRecord): RecordOut => ({
		matches_played: played,
		wins,
		losses
	});
	const swapped = ([played, wins, losses]: FixtureRecord): FixtureRecord => [played, losses, wins];

	/** A listed player for a code in any form, or undefined for an unknown or inactive one. */
	function listed(raw: string): MockPlayer | undefined {
		const code = normalizeCode(raw, 'player');
		const player = code.ok ? store.playerByCode(code.value) : undefined;
		return player && store.isListed(player) ? player : undefined;
	}

	/**
	 * The player's partners, most matches first, then most wins, then code. Every partner whose
	 * account is inactive is merged into one "Private player" item with no code, last.
	 */
	function partnersOf(player: MockPlayer): PartnerRecordOut[] {
		const key = keyOf(player);
		const items: PartnerRecordOut[] = [];
		let hidden: PartnerRecordOut | null = null;
		for (const item of (key && PARTNERS[key]) || []) {
			const partner = store.playerByCode(PLAYERS.find((p) => p.key === item.partner)!.code);
			if (!partner) continue;
			const [played, wins, losses] = item.record;
			if (store.isListed(partner)) {
				items.push({
					partner: { code: partner.code, display_name: partner.displayName },
					matches_played: played,
					wins,
					losses
				});
			} else {
				hidden ??= {
					partner: { code: null, display_name: 'Private player' },
					matches_played: 0,
					wins: 0,
					losses: 0
				};
				hidden.matches_played += played;
				hidden.wins += wins;
				hidden.losses += losses;
			}
		}
		items.sort(
			(a, b) =>
				b.matches_played - a.matches_played ||
				b.wins - a.wins ||
				(a.partner.code ?? '').localeCompare(b.partner.code ?? '')
		);
		return hidden ? [...items, hidden] : items;
	}

	/**
	 * The fixture record of `player` against `opponent`, from `player`'s side. A player with no
	 * fixture key, such as one who signed up in this session, has played no one.
	 */
	function between(player: PlayerKey | undefined, opponent: PlayerKey | undefined) {
		const zero: FixtureRecord = [0, 0, 0];
		if (!player || !opponent) return { overall: zero, singles: zero, doubles: zero };
		const ahead = HEAD_TO_HEAD.find((r) => r.player === player && r.opponent === opponent);
		if (ahead) return ahead;
		const behind = HEAD_TO_HEAD.find((r) => r.player === opponent && r.opponent === player);
		if (behind) {
			return {
				overall: swapped(behind.overall),
				singles: swapped(behind.singles),
				doubles: swapped(behind.doubles)
			};
		}
		return { overall: zero, singles: zero, doubles: zero };
	}

	return [
		// The player always sees their own. Anyone else only while the player's stats and match
		// history are both shown to signed-in players.
		http.get('/api/v1/players/{code}/stats/partners', ({ params, response }) => {
			const account = store.currentAccount();
			if (!account) return response.untyped(unauthorized());
			const player = listed(params.code);
			if (!player) return response.untyped(notFound());
			if (player.accountEmail !== account.email && !shown(player)) {
				return response.untyped(notFound());
			}
			return response(200).json({ code: player.code, partners: partnersOf(player) });
		}),

		// Either of the two players sees it while the other's account is active. Anyone else only
		// while both players' stats and match history are shown to signed-in players.
		http.get(
			'/api/v1/players/{code}/stats/head-to-head/{opponent_code}',
			({ params, response }) => {
				const account = store.currentAccount();
				if (!account) return response.untyped(unauthorized());
				const player = listed(params.code);
				const opponent = listed(params.opponent_code);
				if (!player || !opponent || player.code === opponent.code) {
					return response.untyped(notFound());
				}
				const party = [player.accountEmail, opponent.accountEmail].includes(account.email);
				if (!party && !(shown(player) && shown(opponent))) return response.untyped(notFound());
				const found = between(keyOf(player), keyOf(opponent));
				return response(200).json({
					code: player.code,
					opponent: { code: opponent.code, display_name: opponent.displayName },
					overall: record(found.overall),
					singles: record(found.singles),
					doubles: record(found.doubles)
				});
			}
		)
	];
}
