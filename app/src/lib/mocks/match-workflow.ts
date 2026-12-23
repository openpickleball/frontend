import type { components } from '../api/generated/open';
import { buildCode } from '../domain/codes';
import { earliestPlayedOn } from '../domain/scores';
import { clubAllows } from './clubs';
import { counterCode, looseCode } from './codes';
import {
	checkMatch,
	earliestCorrection,
	endDisputedPeriod,
	newestFirst,
	nextSeq,
	normalizePlayer,
	playsInVersions,
	repeatedMatch,
	repeats,
	sameDayMatches,
	unknownPlayers,
	voidStored
} from './match-rules';
import { hasMfa } from './mfa';
import { membershipOf, onHold } from './organizers';
import { isSelfReported, matchByCode, openDisputes, vouchSide } from './player-matches';
import type {
	ChangeResult,
	CorrectResult,
	MockDecision,
	MockMatch,
	MockStore,
	SubmitResult
} from './store';

type MatchCreateIn = components['schemas']['MatchCreateIn'];
/** `separate_from` has a default, so a body may leave it out. */
type MatchSubmitIn = Partial<components['schemas']['MatchSubmitIn']> & MatchCreateIn;

/**
 * The match workflow (backend `apps/matches/api.py` and `workflow.py`): submit, correct, confirm,
 * dispute, withdraw, vouch, and an organizer's settling of a dispute. They take the shared store
 * and read through `store.state`, so a reset reaches them. The same-named methods on the store
 * delegate here, so no handler, test or e2e helper changed. What a player and a viewer read of
 * matches is in `player-matches.ts`. The handlers are in `handlers/`.
 */

/** True when every Club the match names consented to the Event's organizer. */
export function clubConsented(store: MockStore, match: MockMatch): boolean {
	if (!match.club) return true;
	return match.event ? clubAllows(store, match.club.code, match.event.organizer) : false;
}

/**
 * The shared end of `correct_match` and `correct_disputed_match`, once the caller may correct
 * `old`: every code must belong to a player (422), the teams must be the match's own two, in
 * either order (404), the score rules (422) and the duplicate check (409). The old match is
 * voided. A player's correction (`settled` false) is pending with `corrector`'s confirmation.
 * An organizer's (`settled` true) is confirmed, with no player's decision, and keeps the old
 * match's Event and Club. A scoring type or game target left out is the old match's. A correction
 * that keeps the date of a held match is held too, with no vouch yet: the other match of the hold
 * has the same teams and date (`insert_draft`).
 */
export function replaceMatch(
	store: MockStore,
	old: MockMatch,
	body: MatchCreateIn,
	email: string,
	corrector: string | null,
	settled: boolean
): CorrectResult {
	const unknown = unknownPlayers(store, body);
	if (unknown.length > 0) return { ok: false, kind: 'validation', issues: unknown };

	const team = (codes: readonly string[]) =>
		codes
			.map(normalizePlayer)
			.filter((c): c is string => c !== null)
			.sort()
			.join(',');
	const stored = new Set([team(old.teamA), team(old.teamB)]);
	const sent = new Set([team(body.team_a), team(body.team_b)]);
	if (sent.size !== 2 || [...sent].some((t) => !stored.has(t))) {
		return { ok: false, kind: 'not_found' };
	}

	const checked = checkMatch(body, earliestCorrection(store, old, body.played_on), old);
	if (!checked.ok) return { ok: false, kind: 'validation', issues: checked.issues };

	// The old match is voided before the duplicate check, so a correction may repeat it.
	const duplicate = repeatedMatch(store, checked.fields, old);
	if (duplicate) return { ok: false, kind: 'duplicate', existing: duplicate.code };

	const held = old.hold !== undefined && checked.fields.playedOn === old.playedOn;
	voidStored(old);
	const match: MockMatch = {
		...checked.fields,
		code: buildCode('match', counterCode(store.nextCounter(), 11, 'FXD')),
		status: settled ? 'confirmed' : 'pending',
		submittedBy: email,
		seq: nextSeq(store),
		createdAt: new Date().toISOString(),
		decisions: corrector ? [{ player: corrector, decision: 'confirm' }] : [],
		corrects: old.code,
		// An organizer's correction keeps the disputed match's Event, its label and Club.
		...(settled && old.eventLabel ? { eventLabel: old.eventLabel } : {}),
		...(settled && old.event ? { event: { ...old.event } } : {}),
		...(settled && old.club ? { club: { ...old.club } } : {}),
		...(held ? { hold: { vouched: [], otherVouched: false } } : {})
	};
	store.state.matches.push(match);
	return { ok: true, match };
}

/**
 * `create_match` after the request body has passed schema validation. Follows
 * `apps/matches/api.py`: the submitter must play in it (403), every code must belong to
 * a player (422), the score rules (422), then the duplicate check (409). The new match
 * stays pending with the submitter's confirmation, so it waits on the other team.
 *
 * `separate_from` names earlier reports this match is not (backend ADR 0148, `plan_repeat`). An
 * equal match that is not a named report refuses it. A report with other scores that is not named,
 * or a named one that is disputed, is held with it. A code that fits no report has no effect.
 */
export function submitMatch(store: MockStore, email: string, body: MatchSubmitIn): SubmitResult {
	const own = store.playerOfAccount(email);
	const submitted = new Set(
		[...body.team_a, ...body.team_b].map(normalizePlayer).filter((c): c is string => c !== null)
	);
	if (!own || !submitted.has(own.code)) return { ok: false, kind: 'forbidden' };

	const unknown = unknownPlayers(store, body);
	if (unknown.length > 0) return { ok: false, kind: 'validation', issues: unknown };

	const checked = checkMatch(body, earliestPlayedOn());
	if (!checked.ok) return { ok: false, kind: 'validation', issues: checked.issues };
	const typed = (body.separate_from ?? []).map(looseCode);
	const isNamed = (m: MockMatch) => isSelfReported(m) && typed.includes(looseCode(m.code));
	const earlier = sameDayMatches(store, checked.fields);
	const duplicate = earlier.find((m) => repeats(m, checked.fields) && !isNamed(m));
	if (duplicate) return { ok: false, kind: 'duplicate', existing: duplicate.code };
	const held = earlier.filter((m) =>
		isNamed(m) ? m.status === 'disputed' : isSelfReported(m) && !repeats(m, checked.fields)
	);
	for (const other of held) other.hold ??= { vouched: [], otherVouched: false };

	const match: MockMatch = {
		...checked.fields,
		...(earlier.some(isNamed) ? { anotherMatch: true } : {}),
		...(held.length > 0 ? { hold: { vouched: [], otherVouched: false } } : {}),
		code: buildCode('match', counterCode(store.nextCounter(), 11, 'NEW')),
		status: 'pending',
		submittedBy: email,
		seq: nextSeq(store),
		createdAt: new Date().toISOString(),
		// The submission is the submitter's own confirmation (backend #197).
		decisions: [{ player: own.code, decision: 'confirm' }]
	};
	store.state.matches.push(match);
	return { ok: true, match };
}

/**
 * `correct_match` after the request body has passed schema validation (backend#267). Follows
 * `apps/matches/api.py`: anyone who did not play, and a match with an Event or Club or one an
 * app sent, get the unknown-code 404 first. A match that is not pending or disputed is a 409. Then every code
 * must belong to a player (422), the teams must be the match's own two, in either order (404),
 * the score rules (422) and the duplicate check (409). The old match is voided, and the
 * correction is pending with the corrector's confirmation, submitted by the corrector. A
 * scoring type, game target, win-by or score cap left out is the old match's, and a null score
 * cap removes it.
 */
export function correctMatch(
	store: MockStore,
	email: string,
	code: string,
	body: MatchCreateIn
): CorrectResult {
	const old = matchByCode(store, code);
	const own = store.playerOfAccount(email);
	if (
		!old ||
		!own ||
		old.event ||
		old.club ||
		old.sentByApp ||
		![...old.teamA, ...old.teamB].includes(own.code)
	) {
		return { ok: false, kind: 'not_found' };
	}
	if (old.status !== 'pending' && old.status !== 'disputed') {
		return { ok: false, kind: 'conflict' };
	}
	return replaceMatch(store, old, body, email, own.code, false);
}

/**
 * `workflow.confirm_match` and `workflow.dispute_match` for a participant. Anyone who
 * did not play gets the unknown-code 404. A disputed or voided match cannot be
 * confirmed, and a voided one cannot be disputed (409).
 */
export function changeMatch(
	store: MockStore,
	email: string,
	code: string,
	action: 'confirm' | 'dispute'
): ChangeResult {
	const match = matchByCode(store, code);
	const own = store.playerOfAccount(email);
	if (!match || !own || ![...match.teamA, ...match.teamB].includes(own.code)) {
		return { ok: false, kind: 'not_found' };
	}
	const has = (decision: MockDecision['decision']) =>
		match.decisions.some((d) => d.player === own.code && d.decision === decision);
	const record = (decision: MockDecision['decision']): boolean => {
		if (has(decision)) return false;
		match.decisions.push({ player: own.code, decision });
		return true;
	};

	if (action === 'confirm') {
		if (match.status !== 'pending' && match.status !== 'confirmed') {
			return { ok: false, kind: 'conflict' };
		}
		record('confirm');
		if (match.status === 'pending' && store.bothTeamsConfirmed(match)) {
			match.status = 'confirmed';
		}
		return { ok: true, match };
	}
	if (match.status === 'voided') return { ok: false, kind: 'conflict' };
	// A player disputes a match once: a repeat, also after they withdrew, changes nothing.
	const added = record('dispute');
	if (added && match.status !== 'disputed') {
		match.disputedFrom = match.status;
		match.disputedSince = match.decisions.length - 1;
		match.status = 'disputed';
	}
	return { ok: true, match };
}

/**
 * What a trusted submitter's repeat does to a pending match (`record_match`): an organizer or an
 * app sent the same result, so the match is confirmed and its players are told. It stays as it was
 * recorded, so a player's own report gets no Event, and is rated only once a player on each team
 * confirmed it (backend#647).
 */
export function confirmRepeated(store: MockStore, match: MockMatch): void {
	match.status = 'confirmed';
	store.notifyPlayers([...match.teamA, ...match.teamB], 'match_recorded', match.code);
}

/**
 * `workflow.withdraw_dispute` for a participant. Anyone who did not play gets the
 * unknown-code 404. A voided match is a 409 first, even after a withdraw. A repeat withdraw
 * changes nothing. A match that is not disputed, or has no open dispute of theirs, is a 409.
 * The match stays disputed while another player's dispute is open, and goes back to how it
 * was before the dispute once none is.
 */
export function withdrawDispute(store: MockStore, email: string, code: string): ChangeResult {
	const match = matchByCode(store, code);
	const own = store.playerOfAccount(email);
	if (!match || !own || ![...match.teamA, ...match.teamB].includes(own.code)) {
		return { ok: false, kind: 'not_found' };
	}
	if (match.status === 'voided') return { ok: false, kind: 'conflict' };
	if (match.decisions.some((d) => d.player === own.code && d.decision === 'withdraw')) {
		return { ok: true, match };
	}
	const open = openDisputes(match);
	if (!open.has(own.code)) return { ok: false, kind: 'conflict' };
	match.decisions.push({ player: own.code, decision: 'withdraw' });
	if (open.size === 1) {
		match.status = match.disputedFrom ?? 'pending';
		endDisputedPeriod(match);
	}
	return { ok: true, match };
}

export function bothTeamsConfirmed(match: MockMatch): boolean {
	const confirmed = new Set(
		match.decisions.filter((d) => d.decision === 'confirm').map((d) => d.player)
	);
	return match.teamA.some((c) => confirmed.has(c)) && match.teamB.some((c) => confirmed.has(c));
}

/**
 * `workflow.vouch_for_match`. An Event match is vouched for by a member of its organizer who may
 * settle it (`maySettle`), and a match with no Event and no Club by its players. Anyone else gets
 * the unknown-code 404. A voided match, and a match no hold keeps, are a 409. A repeat changes
 * nothing. The hold ends once this match is vouched for, by the organizer or by a player of each
 * team, and the other match was too.
 */
export function vouch(store: MockStore, email: string, code: string): ChangeResult {
	const match = matchByCode(store, code);
	const side = match && vouchSide(store, email, match);
	if (!match || !side) return { ok: false, kind: 'not_found' };
	if (match.status === 'voided' || !match.hold) return { ok: false, kind: 'conflict' };
	const { vouched, otherVouched } = match.hold;
	if (!vouched.includes(side)) vouched.push(side);
	if ((side === 'organizer' || vouched.length === 2) && otherVouched) delete match.hold;
	return { ok: true, match };
}

// Settling disputes on an organizer's Event matches (backend ADR 0034, backend#273)

/**
 * `can_settle_dispute` without the status: the account is a member of the verified
 * organizer that ran the match's Event, has two-factor, and its player plays neither in the
 * match nor in an earlier or later version of it (a corrected match).
 */
export function maySettle(store: MockStore, email: string, match: MockMatch): boolean {
	const account = store.accountByEmail(email);
	if (!account || !hasMfa(account) || !match.event) return false;
	const organizer = match.event.organizer;
	if (!membershipOf(account, organizer)?.verified || onHold(account, organizer)) return false;
	return !playsInVersions(store, email, match);
}

/** `list_organizer_disputes`: the disputed matches the account may settle, newest first. */
export function listOrganizerDisputes(
	store: MockStore,
	email: string,
	limit: number,
	offset: number
): { items: MockMatch[]; count: number } {
	const all = store.state.matches
		.filter((m) => m.status === 'disputed' && store.maySettle(email, m))
		.sort(newestFirst);
	return { items: all.slice(offset, offset + limit), count: all.length };
}

/**
 * `resolve_match_dispute` after the body passed schema validation. Anyone who may not settle
 * the match gets the unknown-code 404, then a match that is not disputed is a 409. A match
 * settled as confirmed keeps its hold, and a voided one has none.
 */
export function resolveDispute(
	store: MockStore,
	email: string,
	code: string,
	outcome: 'confirmed' | 'voided'
): ChangeResult {
	const match = matchByCode(store, code);
	if (!match || !store.maySettle(email, match)) return { ok: false, kind: 'not_found' };
	if (match.status !== 'disputed') return { ok: false, kind: 'conflict' };
	match.status = outcome;
	match.settledDispute = true;
	endDisputedPeriod(match);
	if (outcome === 'voided') delete match.hold;
	return { ok: true, match };
}

/**
 * `correct_disputed_match` after the body passed schema validation. As `resolveDispute`, and
 * every Club the match names must have consented to the organizer (a 404 without it). The
 * disputed match is voided and the correction is created confirmed.
 */
export function correctDisputedMatch(
	store: MockStore,
	email: string,
	code: string,
	body: MatchCreateIn
): CorrectResult {
	const old = matchByCode(store, code);
	if (!old || !store.maySettle(email, old)) return { ok: false, kind: 'not_found' };
	if (old.status !== 'disputed') return { ok: false, kind: 'conflict' };
	if (!clubConsented(store, old)) return { ok: false, kind: 'not_found' };
	return replaceMatch(store, old, body, email, null, true);
}
