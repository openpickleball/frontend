/**
 * Helpers for this feature's tests: made-up domain matches and codes.
 */
import {
	buildCode,
	type Game,
	type Match,
	type MatchCode,
	type Player,
	type PlayerCode,
	type Team,
	type VoidDispute
} from '#lib/domain/index.js';

export const TAMSIN = buildCode('player', '4RWN8TQ') as PlayerCode;
export const OREN = buildCode('player', '9HJD3XK') as PlayerCode;
export const BEA = buildCode('player', 'M2CF7YP') as PlayerCode;
export const KIT = buildCode('player', 'T6BZ0NQ') as PlayerCode;

export const player = (code: PlayerCode | null, displayName: string): Player => ({
	code,
	displayName
});

export const tamsin = player(TAMSIN, 'Tamsin Vale');
export const oren = player(OREN, 'Oren Quill');
export const bea = player(BEA, 'Bea Marlowe');
export const kit = player(KIT, 'Kit Ashdown');
export const deletedPlayer = player(null, 'Deleted player');

export const team = (side: 'a' | 'b', ...players: Player[]): Team => ({ side, players });

export const games = (...scores: [number, number][]): Game[] =>
	scores.map(([teamA, teamB], index) => ({ number: index + 1, teamA, teamB }));

/** Doubles, best of 3, Tamsin and Oren beat Bea and Kit 2-1. Pending unless changed. */
export function sampleMatch(overrides: Partial<Match> = {}): Match {
	return {
		code: buildCode('match', '7QK2H9WD3NF') as MatchCode,
		status: 'pending',
		format: 'doubles',
		playedOn: '2026-11-14',
		bestOf: 3,
		scoringType: 'side_out',
		gameTarget: 11,
		winBy: 2,
		scoreCap: null,
		teamA: team('a', tamsin, oren),
		teamB: team('b', bea, kit),
		games: games([11, 7], [9, 11], [11, 4]),
		viewerSide: null,
		viewerDecision: 'none',
		canDispute: false,
		canWithdrawDispute: false,
		confirmedBySide: null,
		createdAt: '2026-11-14T18:00:00Z',
		event: null,
		club: null,
		sentByApp: null,
		anotherMatch: false,
		voidDispute: null,
		viewerState: null,
		...overrides
	};
}

/**
 * A pending doubles match as the API shows it to a player on side A (Tamsin). `a` and `b` say
 * whether a player on each team has confirmed. `decision` is Tamsin's own latest decision. Its
 * `viewerState` is the backend's for a match with no hold: Needs you until her team confirmed,
 * then Waiting, or the status once it is no longer pending.
 *
 * `canDispute` and `canWithdrawDispute` are the API's answers for a player whose `decision` is the
 * only one she recorded. Pass them in `overrides` for a longer history, such as a dispute she
 * withdrew before she confirmed, or one the organizer settled.
 */
export function viewerMatch(
	{
		a = false,
		b = false,
		decision = 'none'
	}: { a?: boolean; b?: boolean; decision?: Match['viewerDecision'] } = {},
	overrides: Partial<Match> = {}
): Match {
	const status = overrides.status ?? 'pending';
	return sampleMatch({
		viewerSide: 'a',
		viewerDecision: decision,
		canDispute: status !== 'voided' && (decision === 'none' || decision === 'confirm'),
		canWithdrawDispute: status === 'disputed' && decision === 'dispute',
		confirmedBySide: { a, b },
		viewerState: status !== 'pending' ? status : a ? 'waiting' : 'needs-you',
		...overrides
	});
}

/**
 * An Event match its organizer voided, as Tamsin sees it. `dispute` is the dispute of the void: one
 * nobody made, which she can make until 10 January 2027, unless changed.
 */
export function voidedMatch(
	dispute: Partial<VoidDispute> = {},
	overrides: Partial<Match> = {}
): Match {
	return viewerMatch(
		{},
		{
			status: 'voided',
			event: { code: 'E-SEED-0001', name: 'Larkspur Winter League', organizer: 'G-K7MQ-2RD4' },
			voidDispute: {
				open: false,
				endsOn: null,
				canDisputeUntil: '2027-01-10',
				mine: 'none',
				outcome: null,
				...dispute
			},
			...overrides
		}
	);
}
