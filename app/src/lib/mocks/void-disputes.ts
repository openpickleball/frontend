import type { components } from '../api/generated/open';
import { buildCode } from '../domain/codes';
import { counterCode, looseCode } from './codes';
import {
	checkMatch,
	earliestCorrection,
	newestFirst,
	nextSeq,
	normalizePlayer,
	repeatedMatch,
	unknownPlayers
} from './match-rules';
import type { OrganizerChangeResult } from './event-matches';
import type { ChangeResult, MockMatch, MockStore } from './store';

type Schemas = components['schemas'];
type MatchCreateIn = Schemas['MatchCreateIn'];

/**
 * Disputing an organizer's void and settling that dispute (backend ADR 0131, backend#586). They
 * take the shared store, as `events.ts` does. `store.matchOut` reads `voidDisputeOut` and
 * `maySettleVoid` from here. The handlers are in `handlers/void-disputes.ts`.
 */

/** One player's dispute of an organizer's void (`matches.VoidDispute`). Open while `outcome` is null. */
export type MockVoidDispute = {
	player: string;
	/** An ISO time. */
	openedAt: string;
	outcome: Schemas['VoidDisputeOutcome'] | null;
};

/** How many days a void can be disputed (`VOID_DISPUTE_WINDOW_DAYS`). */
const VOID_DISPUTE_WINDOW_DAYS = 30;
/** How many days a dispute waits for the organizer (`MATCH_DISPUTE_EXPIRY_DAYS`). */
const VOID_DISPUTE_EXPIRY_DAYS = 30;

/** The UTC day, `YYYY-MM-DD`, some days after a moment. */
function utcDayAfter(moment: string | Date, days: number): string {
	const day = new Date(moment);
	day.setUTCDate(day.getUTCDate() + days);
	return day.toISOString().slice(0, 10);
}

/**
 * When the organizer's own void of `match` was, if its players may dispute it
 * (`organizer_voided_at`): no match corrects it.
 */
function disputableVoid(store: MockStore, match: MockMatch): string | undefined {
	return store.state.matches.some((m) => m.corrects === match.code)
		? undefined
		: match.organizerVoidedAt;
}

const openVoidDisputes = (match: MockMatch): MockVoidDispute[] =>
	(match.voidDisputes ?? []).filter((d) => d.outcome === null);

/** How the case ended for every player. A withdrawal ends only the player's own dispute. */
const voidDisputeResult = (match: MockMatch): Schemas['VoidDisputeResult'] | null => {
	for (const { outcome } of match.voidDisputes ?? []) {
		if (outcome !== null && outcome !== 'withdrawn') return outcome;
	}
	return null;
};

/** One outcome closes every open dispute, and the match had a settled dispute from then on. */
function closeVoidDisputes(match: MockMatch, outcome: Schemas['VoidDisputeResult']): void {
	for (const dispute of openVoidDisputes(match)) dispute.outcome = outcome;
	match.settledDispute = true;
}

/**
 * `_void_dispute_out`: the dispute of the organizer's void as the viewer sees it. `own` is the
 * viewer's player code when they played in the match. Null for any other void, and for a viewer
 * who neither played nor may settle. It never says who disputed.
 */
export function voidDisputeOut(
	match: MockMatch,
	own: string | undefined,
	settles: boolean
): Schemas['VoidDisputeOut'] | null {
	if (match.status !== 'voided' || !match.organizerVoidedAt) return null;
	if (own === undefined && !settles) return null;
	const [oldest] = openVoidDisputes(match);
	const outcome = voidDisputeResult(match);
	const mine = match.voidDisputes?.find((d) => d.player === own);
	const until = utcDayAfter(match.organizerVoidedAt, VOID_DISPUTE_WINDOW_DAYS);
	const canDispute =
		own !== undefined && !mine && outcome === null && utcDayAfter(new Date(), 0) <= until;
	return {
		open: oldest !== undefined,
		ends_on: oldest ? utcDayAfter(oldest.openedAt, VOID_DISPUTE_EXPIRY_DAYS) : null,
		can_dispute_until: canDispute ? until : null,
		my_dispute: !mine
			? 'none'
			: mine.outcome === null
				? 'open'
				: mine.outcome === 'withdrawn'
					? 'withdrawn'
					: 'closed',
		outcome
	};
}

/**
 * `settles_void_dispute`: `maySettle`, for an organizer out of its trial and a match not
 * recorded during it. The member who voided the match may settle it.
 */
export function maySettleVoid(store: MockStore, email: string, match: MockMatch): boolean {
	const membership = store
		.accountByEmail(email)
		?.organizers?.find((m) => looseCode(m.organizer) === looseCode(match.event?.organizer ?? ''));
	return !match.trial && !membership?.in_trial && store.maySettle(email, match);
}

/**
 * `workflow.dispute_void`: for a player of the match, else the unknown-code 404. Only the
 * organizer's own void, until a dispute of it was settled or ended, and for 30 days (409). A
 * repeat, also after they withdrew, changes nothing. The dispute that opens the case tells the
 * members who may settle it and the players who have not disputed.
 */
export function disputeVoid(store: MockStore, email: string, code: string): ChangeResult {
	const match = store.matchForParticipant(email, code);
	const own = store.playerOfAccount(email);
	if (!match || !own) return { ok: false, kind: 'not_found' };
	const voidedAt = disputableVoid(store, match);
	if (!voidedAt || voidDisputeResult(match) !== null) return { ok: false, kind: 'conflict' };
	const rows = (match.voidDisputes ??= []);
	if (rows.some((d) => d.player === own.code)) return { ok: true, match };
	if (utcDayAfter(new Date(), 0) > utcDayAfter(voidedAt, VOID_DISPUTE_WINDOW_DAYS)) {
		return { ok: false, kind: 'conflict' };
	}
	const opens = openVoidDisputes(match).length === 0;
	rows.push({ player: own.code, openedAt: new Date().toISOString(), outcome: null });
	if (opens) {
		for (const { email: member } of store.state.accounts) {
			if (maySettleVoid(store, member, match)) {
				store.notify(member, 'match_void_disputed', match.code);
			}
		}
		const quiet = [...match.teamA, ...match.teamB].filter((c) => !rows.some((d) => d.player === c));
		store.notifyPlayers(quiet, 'match_void_disputed', match.code);
	}
	return { ok: true, match };
}

/**
 * `workflow.withdraw_void_dispute`: closes the player's own dispute only. A repeat changes
 * nothing. With none, or one that ended, it is a 409.
 */
export function withdrawVoidDispute(store: MockStore, email: string, code: string): ChangeResult {
	const match = store.matchForParticipant(email, code);
	const own = store.playerOfAccount(email);
	if (!match || !own) return { ok: false, kind: 'not_found' };
	const row = match.voidDisputes?.find((d) => d.player === own.code);
	if (!row || (row.outcome !== null && row.outcome !== 'withdrawn')) {
		return { ok: false, kind: 'conflict' };
	}
	row.outcome = 'withdrawn';
	return { ok: true, match };
}

/** `list_my_void_disputes`: matches the player played in whose void is disputed, whoever did. */
export function listMyVoidDisputes(
	store: MockStore,
	email: string,
	limit: number,
	offset: number
): { items: MockMatch[]; count: number } {
	const own = store.playerOfAccount(email);
	if (!own) return { items: [], count: 0 };
	const all = store.state.matches
		.filter((m) => [...m.teamA, ...m.teamB].includes(own.code))
		.filter((m) => openVoidDisputes(m).length > 0)
		.sort(newestFirst);
	return { items: all.slice(offset, offset + limit), count: all.length };
}

/** `list_organizer_void_disputes`: the disputed voids the account may settle. */
export function listOrganizerVoidDisputes(
	store: MockStore,
	email: string,
	limit: number,
	offset: number
): { items: MockMatch[]; count: number } {
	const all = store.state.matches
		.filter((m) => openVoidDisputes(m).length > 0 && maySettleVoid(store, email, m))
		.sort(newestFirst);
	return { items: all.slice(offset, offset + limit), count: all.length };
}

/**
 * `resolve_void_dispute` after the body passed schema validation. Anyone who may not settle it
 * gets the unknown-code 404, then a void with no open dispute is a 409. Keeping the void tells
 * the players whose dispute was open. A restore records the same match again, by today's rules.
 */
export function resolveVoidDispute(
	store: MockStore,
	email: string,
	code: string,
	outcome: Schemas['VoidResolution']
): OrganizerChangeResult {
	const match = store.matchByCode(code);
	if (!match || !maySettleVoid(store, email, match)) return { ok: false, kind: 'not_found' };
	if (outcome === 'upheld') {
		const open = openVoidDisputes(match);
		if (open.length === 0) return { ok: false, kind: 'conflict' };
		closeVoidDisputes(match, 'upheld');
		store.notifyPlayers(
			open.map((d) => d.player),
			'match_voided',
			match.code
		);
		return { ok: true, match, created: false };
	}
	const settled = settleVoidWith(store, email, match, 'restored', {
		format: match.format,
		played_on: match.playedOn,
		team_a: match.teamA,
		team_b: match.teamB,
		games: match.games.map((g) => ({ team_a: g.a, team_b: g.b })),
		best_of: match.bestOf
	});
	if (settled.ok || settled.kind !== 'validation') return settled;
	// `_on_recorded_match`: the request has none of the match's fields, so they go under `match`.
	const issues = settled.issues.map((issue) => ({
		...issue,
		field: issue.field === 'match' ? 'match' : `match.${issue.field.replace(/^body\./, '')}`
	}));
	return { ...settled, issues };
}

/**
 * `correct_disputed_void` after the body passed schema validation. The teams may differ from
 * the voided match's. It may keep that match's own inactive players.
 */
export function correctDisputedVoid(
	store: MockStore,
	email: string,
	code: string,
	body: MatchCreateIn
): OrganizerChangeResult {
	const match = store.matchByCode(code);
	if (!match || !maySettleVoid(store, email, match)) return { ok: false, kind: 'not_found' };
	const before = [...match.teamA, ...match.teamB];
	const unknown = unknownPlayers(store, body, (c) => store.isActivePlayer(c) || before.includes(c));
	if (unknown.length > 0) return { ok: false, kind: 'validation', issues: unknown };
	return settleVoidWith(store, email, match, 'corrected', body);
}

/**
 * `_settle_void_with_match`: the new confirmed match that ends the dispute. In the backend's
 * order: a member among the new players and a Club without consent are a 404, no open dispute a
 * 409, then the score rules (422) and an exact copy (409). The voided match stays as it is, and
 * a refusal leaves the dispute open.
 */
function settleVoidWith(
	store: MockStore,
	email: string,
	old: MockMatch,
	outcome: 'restored' | 'corrected',
	body: MatchCreateIn
): OrganizerChangeResult {
	const own = store.playerOfAccount(email)?.code;
	const sent = [...body.team_a, ...body.team_b].map((raw) => normalizePlayer(raw) as string);
	if ((own !== undefined && sent.includes(own)) || !store.clubConsented(old)) {
		return { ok: false, kind: 'not_found' };
	}
	if (openVoidDisputes(old).length === 0) return { ok: false, kind: 'conflict' };
	const event = store.state.events.find((e) => e.code === old.event?.code);
	const checked = checkMatch(body, earliestCorrection(store, old, body.played_on), old, event);
	if (!checked.ok) return { ok: false, kind: 'validation', issues: checked.issues };
	const repeated = repeatedMatch(store, checked.fields);
	if (repeated) {
		return { ok: false, kind: 'duplicate', existing: store.visibleCode(email, repeated) };
	}
	const match: MockMatch = {
		...checked.fields,
		code: buildCode('match', counterCode(store.nextCounter(), 11, 'EVR')),
		status: 'confirmed',
		submittedBy: email,
		seq: nextSeq(store),
		createdAt: new Date().toISOString(),
		decisions: [],
		corrects: old.code,
		...(old.eventLabel ? { eventLabel: old.eventLabel } : {}),
		...(old.event ? { event: { ...old.event } } : {}),
		...(old.club ? { club: { ...old.club } } : {})
	};
	store.state.matches.push(match);
	closeVoidDisputes(old, outcome);
	store.notifyPlayers(sent, 'match_recorded', match.code);
	const leftOut = [...old.teamA, ...old.teamB].filter((c) => !sent.includes(c));
	store.notifyPlayers(leftOut, 'match_voided', old.code);
	return { ok: true, match, created: true };
}
