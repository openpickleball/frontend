import type { components } from '../api/generated/open';
import { PLAYERS, RATING_HISTORY, RATINGS } from './fixtures';
import { newestFirst } from './match-rules';
import { CANNOT_EXPLAIN, explainChange, NO_CHANGE } from './rating-explanation';
import type { ListResult, MockHold, MockMatch, MockPlayer, MockStore } from './store';
import { maySettleVoid, voidDisputeOut } from './void-disputes';

type Schemas = components['schemas'];
type MatchOut = Schemas['MatchOut'];
type MatchRatingChangeOut = Schemas['MatchRatingChangeOut'];
type MyMatchOut = Schemas['MyMatchOut'];
type MyMatchPageOut = Schemas['MyMatchPageOut'];
type MyMatchState = Schemas['MyMatchState'];
type PagedRatingHistoryItemOut = Schemas['PagedRatingHistoryItemOut'];
type PlayerMatchOut = Schemas['PlayerMatchOut'];
type RatingHistoryItemOut = Schemas['RatingHistoryItemOut'];

/** What the backend calls a hidden player (ADR 0139): the account was deleted, or is turned off. */
export const DELETED_PLAYER_NAME = 'Deleted player';
export const INACTIVE_PLAYER_NAME = 'Inactive player';

/**
 * What a player and a viewer read of matches (backend `apps/matches/api.py` and
 * `apps/ratings/api.py`): a match as the viewer sees it, a player's rating history, and the lists
 * of a player's matches (all, awaiting confirmation, by state, on hold). They take the shared
 * store and read through `store.state`, so a reset reaches them. The same-named methods on the
 * store delegate here, so no handler, test or e2e helper changed. The workflow (submit, correct,
 * confirm, dispute, vouch, settle) is in `match-workflow.ts`. The handlers are in `handlers/`.
 */

/**
 * The order `viewer_state` picks one state in when a match is in several (backend#423,
 * `VIEWER_STATE_PRIORITY` in apps/matches/workflow.py): the first that holds wins.
 */
const VIEWER_STATE_PRIORITY: readonly MyMatchState[] = [
	'voided',
	'disputed',
	'needs-you',
	'on-hold',
	'waiting',
	'confirmed'
];

/**
 * The one state of a match the player `ownCode` played in, from their side (`viewer_state`): the
 * first of `VIEWER_STATE_PRIORITY` that holds. Every match is in at least Confirmed, Disputed,
 * Voided or a pending state, so one always holds.
 */
function viewerStateOf(m: MockMatch, ownCode: string): MyMatchState {
	return VIEWER_STATE_PRIORITY.find((st) => inMyState(m, ownCode, st))!;
}

/** A match its players reported: it has no Event and no Club, and no app sent it. */
export function isSelfReported(m: MockMatch): boolean {
	return !m.event && !m.club && !m.sentByApp;
}

/**
 * Whether the match waits for the team of `ownCode` to confirm it (`awaiting_confirmation`): they
 * played in it, no one on their team confirmed it, and it is pending, or it is a self-reported
 * match an organizer or an app confirmed, which is rated only once each team confirmed (backend#647).
 */
function awaitsTeamOf(m: MockMatch, ownCode: string): boolean {
	const team = [m.teamA, m.teamB].find((players) => players.includes(ownCode));
	if (!team) return false;
	if (m.status !== 'pending' && !(m.status === 'confirmed' && isSelfReported(m))) return false;
	return !m.decisions.some((d) => d.decision === 'confirm' && team.includes(d.player));
}

/**
 * Whether a match the player `ownCode` played in is in `state`, from their side (backend#407,
 * `_state_filter`): the rules of `list_my_matches`' `show` filter and of `viewer_state`.
 *
 * - `needs-you`: it waits for the player's team to confirm it (`awaitsTeamOf`), or held, not
 *   voided, with no Event and no Club, and no one on the player's team vouched.
 * - `waiting`: pending and the player's team confirmed.
 * - `disputed`, `confirmed`, `voided`: the status.
 * - `on-hold`: held and not voided, whoever may vouch.
 */
function inMyState(m: MockMatch, ownCode: string, state: MyMatchState): boolean {
	const side = m.teamA.includes(ownCode) ? 'A' : 'B';
	switch (state) {
		case 'needs-you':
			return (
				awaitsTeamOf(m, ownCode) ||
				(!!m.hold && m.status !== 'voided' && !m.event && !m.club && !m.hold.vouched.includes(side))
			);
		case 'waiting':
			return m.status === 'pending' && !awaitsTeamOf(m, ownCode);
		case 'on-hold':
			return !!m.hold && m.status !== 'voided';
		case 'disputed':
		case 'confirmed':
		case 'voided':
			return m.status === state;
	}
}

/**
 * `workflow.can_dispute` for a player in the match: it is not voided, and they never disputed it. A
 * dispute they withdrew or an organizer settled is still their one dispute.
 */
function canDispute(m: MockMatch, ownCode: string): boolean {
	return (
		m.status !== 'voided' &&
		!m.decisions.some((d) => d.player === ownCode && d.decision === 'dispute')
	);
}

/**
 * The players with an open dispute, as `workflow.open_disputes_of`: they disputed the match in its
 * current disputed period and did not withdraw. Empty when the match is not disputed.
 */
export function openDisputes(m: MockMatch): Set<string> {
	if (m.status !== 'disputed') return new Set();
	const withdrew = new Set(
		m.decisions.filter((d) => d.decision === 'withdraw').map((d) => d.player)
	);
	return new Set(
		m.decisions
			.slice(m.disputedSince ?? 0)
			.filter((d) => d.decision === 'dispute' && !withdrew.has(d.player))
			.map((d) => d.player)
	);
}

/**
 * `list_player_rating_history`: one page of a player's rating history, newest first, or
 * undefined (a 404) for an unknown code, and for another viewer when the player's account
 * is inactive. Every signed-in viewer sees it (backend ADR 0097). The player always sees
 * their own, with every match. Anyone else gets the doubles categories' rows only while the
 * gender division is shown to them, and sees a match only as the backend shows it
 * (`showsMatchTo`).
 * The history is fixed fixture data: recording a match here adds no change.
 */
export function ratingHistoryFor(
	store: MockStore,
	code: string,
	viewerEmail: string,
	limit: number,
	offset: number
): PagedRatingHistoryItemOut | undefined {
	const player = store.playerByCode(code);
	if (!player) return undefined;
	const own = player.accountEmail === viewerEmail;
	if (!own && !store.isListed(player)) return undefined;
	const key = PLAYERS.find((p) => p.code === code)?.key;
	const categories = store.showsCategories(player, viewerEmail);
	const all = ((key && RATING_HISTORY[key]) || []).filter(
		(item) => categories || item.rating_format === 'singles' || item.rating_format === 'doubles'
	);
	const items = structuredClone(all.slice(offset, offset + limit)).map((item) =>
		own || showsMatchTo(store, item, player, viewerEmail) ? item : { ...item, match: null }
	);
	return { items, count: all.length };
}

/**
 * Whether another viewer sees the match behind a history row, as the backend decides it
 * (backend#359, `_visible_match` in apps/ratings/api.py): only for a live update from a
 * singles match that is confirmed now, while the opponent's account is active, so their
 * ratings are shown to the viewer (`rating_shown_to`, backend ADR 0097). A hold is not
 * checked. A doubles match's code is never shown to anyone but the player, because
 * it would name their partner and opponents.
 */
export function showsMatchTo(
	store: MockStore,
	item: RatingHistoryItemOut,
	player: MockPlayer,
	viewerEmail: string
): boolean {
	if (item.kind !== 'live_update' || item.rating_format !== 'singles' || !item.match) {
		return false;
	}
	const match = matchByCode(store, item.match);
	if (!match || match.format !== 'singles' || match.status !== 'confirmed') {
		return false;
	}
	const opponentCode = [...match.teamA, ...match.teamB].find((c) => c !== player.code);
	const opponent = opponentCode ? store.playerByCode(opponentCode) : undefined;
	if (!opponent) return false;
	if (opponent.accountEmail === viewerEmail) return true;
	return store.isListed(opponent);
}

// Matches

/**
 * The name for a hidden player. `deleteAccount` sets the player's `accountEmail` to null, so that
 * is the sign of a deleted account. A code with no player gets the neutral "Inactive player".
 */
export function hiddenPlayerName(player: MockPlayer | undefined): string {
	return player?.accountEmail === null ? DELETED_PLAYER_NAME : INACTIVE_PLAYER_NAME;
}

/** A match as the viewer sees it. A player with no active account is hidden from everyone else. */
export function matchOut(store: MockStore, match: MockMatch, viewerEmail: string | null): MatchOut {
	const participant = (code: string) => {
		const player = store.playerByCode(code);
		const hidden = { code: null, display_name: hiddenPlayerName(player) };
		if (!player) return hidden;
		const account = player.accountEmail ? store.accountByEmail(player.accountEmail) : undefined;
		const isViewer = viewerEmail !== null && player.accountEmail === viewerEmail;
		if (!account?.active && !isViewer) return hidden;
		return { code: player.code, display_name: player.displayName };
	};
	const own = viewerEmail ? store.playerOfAccount(viewerEmail) : undefined;
	const onA = own !== undefined && match.teamA.includes(own.code);
	const onB = own !== undefined && match.teamB.includes(own.code);
	const confirmedBy = (team: string[]) =>
		match.decisions.some((d) => d.decision === 'confirm' && team.includes(d.player));
	// The latest decision this player recorded, as the backend reports it.
	const latest = onA || onB ? match.decisions.findLast((d) => d.player === own?.code) : undefined;
	const viewer = onA || onB ? own?.code : undefined;
	return {
		code: match.code,
		my_team: onA ? 'A' : onB ? 'B' : null,
		my_decision: latest?.decision ?? 'none',
		confirmed_by_team:
			onA || onB ? { a: confirmedBy(match.teamA), b: confirmedBy(match.teamB) } : null,
		created_at: match.createdAt,
		another_match: match.anotherMatch ?? false,
		status: match.status,
		format: match.format,
		played_on: match.playedOn,
		best_of: match.bestOf,
		scoring_type: match.scoringType,
		game_target: match.gameTarget,
		win_by: match.winBy ?? 2,
		score_cap: match.scoreCap ?? null,
		team_a: match.teamA.map(participant),
		team_b: match.teamB.map(participant),
		games: match.games.map((g, i) => ({ number: i + 1, team_a: g.a, team_b: g.b })),
		event: match.event ? { ...match.event } : null,
		club: match.club ? { ...match.club } : null,
		sent_by_app: match.sentByApp ? { ...match.sentByApp } : null,
		void_dispute: voidDisputeOut(
			match,
			viewer,
			viewerEmail !== null && maySettleVoid(store, viewerEmail, match)
		),
		viewer_state: own && (onA || onB) ? viewerStateOf(match, own.code) : null,
		can_dispute: viewer !== undefined && canDispute(match, viewer),
		can_withdraw_dispute: viewer !== undefined && openDisputes(match).has(viewer)
	};
}

export const TAMSIN = PLAYERS.find((player) => player.key === 'tamsin')!.code;

/**
 * Whether the match is rated now: confirmed, not held and, when its players reported it, confirmed by
 * a player on each team.
 */
function countsNow(store: MockStore, match: MockMatch): boolean {
	return (
		match.status === 'confirmed' &&
		!match.hold &&
		(!isSelfReported(match) || store.bothTeamsConfirmed(match))
	);
}

/**
 * The change a match made to the rating of one of its players. Null unless the match has a made-up
 * change for that player and is rated now (`countsNow`).
 */
function ratingChangeOf(
	store: MockStore,
	match: MockMatch,
	code: string | undefined
): MatchRatingChangeOut | null {
	const delta = code === TAMSIN ? match.ratingDelta : match.otherRatingDeltas?.[code ?? ''];
	return countsNow(store, match) && delta !== undefined
		? { delta, demonstration: true, provisional: false }
		: null;
}

/** Whether every player in the match but those in `except` has an active account. */
function othersListed(store: MockStore, match: MockMatch, except: (string | undefined)[]): boolean {
	return [...match.teamA, ...match.teamB].every((code) => {
		if (except.includes(code)) return true;
		const player = store.playerByCode(code);
		return player !== undefined && store.isListed(player);
	});
}

/**
 * A match as `GET me/matches` sends it: `matchOut` plus the change it made to the viewer's own rating.
 */
export function myMatchOut(store: MockStore, match: MockMatch, viewerEmail: string): MyMatchOut {
	return {
		...matchOut(store, match, viewerEmail),
		rating_change: ratingChangeOf(store, match, store.playerOfAccount(viewerEmail)?.code)
	};
}

/**
 * A match as `GET matches/{code}` sends it: `myMatchOut` plus the text about that change (backend
 * ADR 0166). Null when the match does not count now.
 */
export function myMatchPageOut(
	store: MockStore,
	match: MockMatch,
	viewerEmail: string
): MyMatchPageOut {
	const own = store.playerOfAccount(viewerEmail)?.code;
	const out = myMatchOut(store, match, viewerEmail);
	return { ...out, rating_change_explanation: explanationOf(store, match, own, out.rating_change) };
}

/**
 * `own_match_change()` in `apps/ratings/explanations.py`. A made-up match with a change but no
 * `expectedShare` gets the "can't explain" text, because a guess at the share could contradict the
 * change. So does one with an inactive player.
 */
function explanationOf(
	store: MockStore,
	match: MockMatch,
	own: string | undefined,
	change: MatchRatingChangeOut | null
): string | null {
	if (!countsNow(store, match)) return null;
	if (!change) return NO_CHANGE;
	if (!othersListed(store, match, [own])) return CANNOT_EXPLAIN;
	const onA = match.teamA.includes(own!);
	const sum = (points: number[]) => points.reduce((total, one) => total + one, 0);
	const mine = match.games.map((game) => (onA ? game.a : game.b));
	const theirs = match.games.map((game) => (onA ? game.b : game.a));
	const ahead = sum(mine.map((points, index) => Math.sign(points - theirs[index])));
	const key = PLAYERS.find((player) => player.code === own)?.key;
	// The fixtures hold the share of Tamsin's team, so the other team gets the rest.
	const share = match.expectedShare;
	const withTamsin = (onA ? match.teamA : match.teamB).includes(TAMSIN);
	return explainChange({
		delta: change.delta,
		actual: sum(mine) / (sum(mine) + sum(theirs)),
		expected: share === undefined || withTamsin ? share : 1 - share,
		won: ahead === 0 ? null : ahead > 0,
		singles: match.format === 'singles',
		// A player with no rating in the format is one OPEN is still getting to know.
		reliability: (key && RATINGS[key]?.[match.format]?.reliability) ?? 0,
		selfReported: isSelfReported(match)
	});
}

/**
 * A match as `GET players/{code}/matches` sends it (backend ADR 0156): `matchOut` plus the change it
 * made to the rating of the listed player, `code`, never the viewer's. Null for anyone but that
 * player while another player in the match has an inactive account, whose ratings are not shown. The
 * viewer's own player counts as shown.
 */
export function playerMatchOut(
	store: MockStore,
	match: MockMatch,
	code: string,
	viewerEmail: string
): PlayerMatchOut {
	const viewer = store.playerOfAccount(viewerEmail)?.code;
	const shown = othersListed(store, match, [code, viewer]);
	return {
		...matchOut(store, match, viewerEmail),
		rating_change: viewer === code || shown ? ratingChangeOf(store, match, code) : null
	};
}

export function matchByCode(store: MockStore, code: string): MockMatch | undefined {
	return store.state.matches.find((m) => m.code === code);
}

/**
 * `get_match`: a match in any status, for a player who played in it. Everyone else, with
 * an unknown code or not, gets undefined (a 404 in the API). Organizers get no more than
 * other accounts.
 */
export function matchForParticipant(
	store: MockStore,
	email: string,
	code: string
): MockMatch | undefined {
	const match = matchByCode(store, code);
	const own = store.playerOfAccount(email);
	if (!match || !own || ![...match.teamA, ...match.teamB].includes(own.code)) return undefined;
	return match;
}

/**
 * `list_player_matches`. The player sees every status. Anyone else signed in sees
 * confirmed matches only (backend ADR 0097), and a 404 when the account is inactive.
 */
export function listPlayerMatches(
	store: MockStore,
	viewerEmail: string,
	code: string,
	limit: number,
	offset: number
): ListResult {
	const player = store.playerByCode(code);
	if (!player) return { ok: false, kind: 'not_found' };
	const isOwn = player.accountEmail === viewerEmail;
	if (!isOwn && !store.isListed(player)) return { ok: false, kind: 'not_found' };
	const all = store.state.matches
		.filter((m) => [...m.teamA, ...m.teamB].includes(code))
		.filter((m) => isOwn || m.status === 'confirmed')
		.sort(newestFirst);
	return { ok: true, items: all.slice(offset, offset + limit), count: all.length };
}

/**
 * `list_matches_awaiting_confirmation`: the matches that wait for the team of the signed-in
 * account's player to confirm them (`awaitsTeamOf`), newest first. An account with no player gets
 * an empty page. A disputed or voided match is never listed.
 */
export function listAwaitingConfirmation(
	store: MockStore,
	viewerEmail: string,
	limit: number,
	offset: number
): { items: MockMatch[]; count: number } {
	const own = store.playerOfAccount(viewerEmail);
	if (!own) return { items: [], count: 0 };
	const all = store.state.matches.filter((m) => awaitsTeamOf(m, own.code)).sort(newestFirst);
	return { items: all.slice(offset, offset + limit), count: all.length };
}

/**
 * `list_my_matches` (backend#407): the matches the signed-in account's player played in
 * whose one state (`viewer_state`, `viewerStateOf`) is any of `states`, newest first. No
 * states lists every match the player played in. An account with no player gets an empty
 * page.
 *
 * The backend still filters each state on its own today, so a held confirmed match is in
 * both On hold and Confirmed there. backend#445 changes `show` to this one-state rule, so
 * each Matches pill lists exactly the matches with its tag. The mocks follow backend#445.
 */
export function listMyMatches(
	store: MockStore,
	viewerEmail: string,
	states: readonly MyMatchState[],
	limit: number,
	offset: number,
	format: MatchOut['format'] | null = null
): { items: MockMatch[]; count: number } {
	const own = store.playerOfAccount(viewerEmail);
	if (!own) return { items: [], count: 0 };
	// `format` (backend#645) narrows before paging, so `count` covers only the matching matches.
	const all = store.state.matches
		.filter((m) => [...m.teamA, ...m.teamB].includes(own.code))
		.filter((m) => format === null || m.format === format)
		.filter((m) => states.length === 0 || states.includes(viewerStateOf(m, own.code)))
		.sort(newestFirst);
	return { items: all.slice(offset, offset + limit), count: all.length };
}

/**
 * For whom the account may vouch on a match (`vouch_level`): the organizer, as a member who may
 * settle an Event match, or the team its player played on, in a match with no Event and no Club.
 * Undefined when it may not. Nobody vouches for a Club-only match.
 */
export function vouchSide(
	store: MockStore,
	email: string,
	match: MockMatch
): MockHold['vouched'][number] | undefined {
	if (match.event) return store.maySettle(email, match) ? 'organizer' : undefined;
	const own = store.playerOfAccount(email);
	if (!own || match.club) return undefined;
	if (match.teamA.includes(own.code)) return 'A';
	return match.teamB.includes(own.code) ? 'B' : undefined;
}

/**
 * `list_my_holds`: the held matches the signed-in account may vouch for (`vouchSide`), newest
 * first, that are not voided. `vouched` is true once its side vouched.
 */
export function listMyHolds(
	store: MockStore,
	viewerEmail: string,
	limit: number,
	offset: number
): { items: { match: MockMatch; vouched: boolean }[]; count: number } {
	const all = [...store.state.matches].sort(newestFirst).flatMap((match) => {
		const side = vouchSide(store, viewerEmail, match);
		if (!match.hold || match.status === 'voided' || !side) return [];
		return [{ match, vouched: match.hold.vouched.includes(side) }];
	});
	return { items: all.slice(offset, offset + limit), count: all.length };
}
