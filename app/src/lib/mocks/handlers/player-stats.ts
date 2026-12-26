import { normalizeCode } from '../../domain/codes';
import type { components } from '../../api/generated/open';
import { openHttp as http } from '../http';
import { DELETED_PLAYER_NAME, INACTIVE_PLAYER_NAME, hiddenPlayerName } from '../player-matches';
import { notFound, unauthorized, validationError } from '../responses';
import type { MockMatch, MockPlayer, MockStore } from '../store';
import { countedMatches } from './insights-summary';
import { MINIMUM, performanceOf } from './performance';

type PartnerRecordOut = components['schemas']['PartnerRecordOut'];
type VersusExpectedOut = components['schemas']['PartnershipVersusExpectedOut'];
type RecordOut = components['schemas']['RecordOut'];

/** The result of a match from one team's side: more games won, fewer, or as many (a tie). */
type Result = 'win' | 'loss' | 'tie';

/**
 * `GET players/{code}/stats/partners` and `GET players/{code}/stats/head-to-head/{opponent_code}`,
 * after `list_player_partner_stats` and `get_player_head_to_head` in the backend (backend#416,
 * ADR 0078). Signed-in accounts only. Every hidden case gets the same 404 as an unknown code.
 *
 * The records are worked out from the store's matches, so they always agree with the match feed
 * on the same page: a match counts while it is confirmed and no possible duplicate hold keeps it
 * (`MockMatch.hold`), as the backend counts it. A team wins a match by winning more games, and a
 * tie counts as played but as neither. The settings and accounts come from `store.state` too, so a
 * change in the app shows here.
 *
 * The player's own list also has `versus_expected` on each partner (backend#850), from the same
 * matches as `GET players/{code}/stats/performance`.
 *
 * Kept apart from `open.ts` and `store.ts`, which another change edits. Placed after the OPEN
 * handlers in `createHandlers`, so the `mfa_required` gate there runs first. Only `all` mode
 * serves them, because the real backend has both endpoints.
 */
export function createPlayerStatsHandlers(store: MockStore) {
	// Stats alone decide it now: the match history has no setting (backend ADR 0097).
	const shown = (player: MockPlayer) => player.privacy.stats_visibility === 'signed_in';

	/** A listed player for a code in any form, or undefined for an unknown or inactive one. */
	function listed(raw: string): MockPlayer | undefined {
		const code = normalizeCode(raw, 'player');
		const player = code.ok ? store.playerByCode(code.value) : undefined;
		return player && store.isListed(player) ? player : undefined;
	}

	/** Whom the read answers as (`view_as`), or the refusal, in the order of the OPEN handlers. */
	function readViewer(request: Request, raw: string): Response | string {
		const account = store.currentAccount();
		if (!account) return unauthorized();
		const code = normalizeCode(raw, 'player');
		if (!code.ok) return notFound();
		const viewAs = new URL(request.url).searchParams.get('view_as');
		const viewer = store.readViewer(account.email, code.value, viewAs);
		return viewer.ok ? viewer.email : validationError(viewer.issues);
	}

	const counted = () => store.state.matches.filter((m) => m.status === 'confirmed' && !m.hold);

	/** The result for the team `code` played on, or null when they did not play. */
	function resultFor(match: MockMatch, code: string): Result | null {
		const side = match.teamA.includes(code) ? 'a' : match.teamB.includes(code) ? 'b' : null;
		if (!side) return null;
		const won = match.games.filter((g) => (side === 'a' ? g.a > g.b : g.b > g.a)).length;
		const lost = match.games.filter((g) => (side === 'a' ? g.b > g.a : g.a > g.b)).length;
		return won > lost ? 'win' : won < lost ? 'loss' : 'tie';
	}

	const empty = (): RecordOut => ({ matches_played: 0, wins: 0, losses: 0 });

	function add(record: RecordOut, result: Result): void {
		record.matches_played += 1;
		if (result === 'win') record.wins += 1;
		if (result === 'loss') record.losses += 1;
	}

	/**
	 * The player's partners in counted doubles matches, most matches first, then most wins, then
	 * code. Every hidden partner is merged into one item with no code, last: "Deleted player" when
	 * every one of their accounts was deleted, else "Inactive player".
	 */
	function partnersOf(player: MockPlayer): PartnerRecordOut[] {
		const byCode = new Map<string, RecordOut>();
		for (const match of counted()) {
			if (match.format === 'singles') continue;
			const team = match.teamA.includes(player.code)
				? match.teamA
				: match.teamB.includes(player.code)
					? match.teamB
					: null;
			const result = resultFor(match, player.code);
			if (!team || !result) continue;
			for (const partner of team.filter((code) => code !== player.code)) {
				const record = byCode.get(partner) ?? empty();
				add(record, result);
				byCode.set(partner, record);
			}
		}
		const items: PartnerRecordOut[] = [];
		const hidden = empty();
		let allDeleted = true;
		for (const [code, record] of byCode) {
			const partner = store.playerByCode(code);
			if (partner && store.isListed(partner)) {
				items.push({ partner: { code, display_name: partner.displayName }, ...record });
			} else {
				allDeleted &&= hiddenPlayerName(partner) === DELETED_PLAYER_NAME;
				hidden.matches_played += record.matches_played;
				hidden.wins += record.wins;
				hidden.losses += record.losses;
			}
		}
		items.sort(
			(a, b) =>
				b.matches_played - a.matches_played ||
				b.wins - a.wins ||
				(a.partner.code ?? '').localeCompare(b.partner.code ?? '')
		);
		if (hidden.matches_played > 0) {
			const name = allDeleted ? DELETED_PLAYER_NAME : INACTIVE_PLAYER_NAME;
			items.push({ partner: { code: null, display_name: name }, ...hidden });
		}
		return items;
	}

	/** The player's results with one partner against what was expected, in their counted doubles. */
	function versusExpected(player: string, partner: string): VersusExpectedOut {
		const together = countedMatches(store, player).filter(
			({ match, own }) => match.format !== 'singles' && own.includes(partner)
		);
		const compared = together
			.map((side) => performanceOf(store, side))
			.filter((one) => one !== null);
		const total = compared.reduce((sum, one) => sum + one.difference, 0);
		return {
			matches_compared: compared.length,
			matches_left_out: together.length - compared.length,
			minimum: MINIMUM,
			needed: Math.max(MINIMUM - compared.length, 0),
			average_difference: compared.length < MINIMUM ? null : total / compared.length,
			provisional: false,
			demonstration: true
		};
	}

	/** The partners in the player's own list: the hidden ones' item has no results. */
	const withResults = (player: MockPlayer, items: PartnerRecordOut[]) =>
		items.map((item) => ({
			...item,
			versus_expected:
				item.partner.code == null ? null : versusExpected(player.code, item.partner.code)
		}));

	/** `player`'s record against `opponent` in counted matches on opposite teams. */
	function between(player: string, opponent: string) {
		const overall = empty();
		const singles = empty();
		const doubles = empty();
		if (player === opponent) return { overall, singles, doubles };
		for (const match of counted()) {
			const opposite =
				(match.teamA.includes(player) && match.teamB.includes(opponent)) ||
				(match.teamB.includes(player) && match.teamA.includes(opponent));
			const result = resultFor(match, player);
			if (!opposite || !result) continue;
			add(overall, result);
			add(match.format === 'singles' ? singles : doubles, result);
		}
		return { overall, singles, doubles };
	}

	return [
		// The player always sees their own. Anyone else only while the player's stats are shown to
		// signed-in players (the match history has no setting, ADR 0097).
		http.get('/api/v1/players/{code}/stats/partners', ({ request, params, response }) => {
			const viewer = readViewer(request, params.code);
			if (typeof viewer !== 'string') return response.untyped(viewer);
			const player = listed(params.code);
			if (!player) return response.untyped(notFound());
			// A preview (`view_as`) answers as somebody else, so it is not the player's own.
			const own = player.accountEmail === viewer;
			if (!own && !shown(player)) return response.untyped(notFound());
			const partners = partnersOf(player);
			return response(200).json(
				{ code: player.code, partners: own ? withResults(player, partners) : partners },
				{ headers: { 'Cache-Control': 'no-store' } }
			);
		}),

		// Either of the two players sees it while the other's account is active. Anyone else only
		// while both players' stats are shown to signed-in players. The same code
		// twice is zero records, as the backend sends it.
		http.get(
			'/api/v1/players/{code}/stats/head-to-head/{opponent_code}',
			({ request, params, response }) => {
				const viewer = readViewer(request, params.code);
				if (typeof viewer !== 'string') return response.untyped(viewer);
				const player = listed(params.code);
				const opponent = listed(params.opponent_code);
				if (!player || !opponent) return response.untyped(notFound());
				const party = [player.accountEmail, opponent.accountEmail].includes(viewer);
				if (!party && !(shown(player) && shown(opponent))) return response.untyped(notFound());
				return response(200).json({
					code: player.code,
					opponent: { code: opponent.code, display_name: opponent.displayName },
					...between(player.code, opponent.code)
				});
			}
		)
	];
}
