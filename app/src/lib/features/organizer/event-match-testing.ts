/** Helpers for the tests of an Event's matches: made-up matches, an Event and its members. */
import {
	buildCode,
	type EventMatch,
	type MatchCode,
	type OrganizerEvent,
	type Player,
	type PlayerCode
} from '#lib/domain/index.js';
import { session, type OrganizerMembership } from '#lib/features/auth/index.js';

/** Runs 2026-11-02 to 2026-12-14, so its matches can change until 2027-01-13 (UTC). */
export const LEAGUE: OrganizerEvent = {
	code: 'E-TEST-0001',
	name: 'Larkspur Winter League',
	kind: 'league',
	organizer: 'G-K7MQ-2RD4',
	club: null,
	startDate: '2026-11-02',
	endDate: '2026-12-14'
};
export const DURING = new Date('2026-12-12T12:00:00Z');
export const LAST_MINUTE = new Date('2027-01-13T23:59:00Z');
export const DAY_AFTER = new Date('2027-01-14T00:01:00Z');

export const MEMBER: OrganizerMembership = {
	organizer: LEAGUE.organizer,
	name: 'Larkspur Paddle League',
	role: 'match_manager',
	verified: true,
	verification_requested: false,
	in_trial: false,
	trial: null
};
export const IN_TRIAL: OrganizerMembership = {
	...MEMBER,
	in_trial: true,
	trial: { confirmed_matches: 3, matches_required: 10, earliest_end: '2026-12-28' }
};

export function signInMember(membership: OrganizerMembership = MEMBER): void {
	session.apply({ status: 'signed_in', email: 'manager@example.com' });
	session.organizers = [membership];
	session.mfaEnrolled = true;
}

export const matchCode = (random: string): MatchCode => buildCode('match', random) as MatchCode;

const player = (random: string, displayName: string): Player => ({
	code: buildCode('player', random) as PlayerCode,
	displayName
});

/** Tamsin and Oren beat Bea and Kit 2-1 in the league, confirmed, unless changed. */
export function eventMatch(overrides: Partial<EventMatch> = {}): EventMatch {
	return {
		code: matchCode('7QK2H9WD3NF'),
		status: 'confirmed',
		format: 'doubles',
		playedOn: '2026-11-14',
		bestOf: 3,
		scoringType: 'side_out',
		gameTarget: 11,
		winBy: 2,
		scoreCap: null,
		teamA: {
			side: 'a',
			players: [player('4RWN8TQ', 'Tamsin Vale'), player('9HJD3XK', 'Oren Quill')]
		},
		teamB: {
			side: 'b',
			players: [player('M2CF7YP', 'Bea Marlowe'), player('T6BZ0NQ', 'Kit Ashdown')]
		},
		games: [
			{ number: 1, teamA: 11, teamB: 7 },
			{ number: 2, teamA: 9, teamB: 11 },
			{ number: 3, teamA: 11, teamB: 4 }
		],
		viewerSide: null,
		viewerDecision: 'none',
		canDispute: false,
		canWithdrawDispute: false,
		confirmedBySide: null,
		createdAt: '2026-11-14T18:00:00Z',
		event: { code: LEAGUE.code, name: LEAGUE.name, organizer: LEAGUE.organizer },
		club: null,
		sentByApp: null,
		anotherMatch: false,
		voidDispute: null,
		viewerState: null,
		resultsFile: null,
		eventLabel: '',
		...overrides
	};
}

/** The same match as a member who played in it gets it. */
export const playedByMember = (overrides: Partial<EventMatch> = {}): EventMatch =>
	eventMatch({
		viewerSide: 'b',
		viewerDecision: 'none',
		viewerState: overrides.status === 'pending' ? 'needs-you' : (overrides.status ?? 'confirmed'),
		confirmedBySide: { a: true, b: false },
		...overrides
	});
