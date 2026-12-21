import { describe, expect, it } from 'vitest';
import { buildCode, parseMatchCode, parsePlayerCode, type PlayerCode } from './codes';
import {
	awaitsTeams,
	gameWinner,
	gamesWon,
	isPending,
	isSelfReported,
	needsViewerConfirmation,
	otherSide,
	sideOf,
	waitingOnOtherTeam,
	winner,
	type Match,
	type Player
} from './models';

function player(random: string, displayName: string): Player & { code: PlayerCode } {
	const result = parsePlayerCode(buildCode('player', random));
	if (!result.ok) throw new Error('fixture code is invalid');
	return { code: result.value, displayName };
}

const sam = player('SAM1111', 'Sam Example');
const alex = player('AJX1111', 'Alex Example');
const robin = player('RBN1111', 'Robin Example');
const kit = player('KEN1111', 'Kit Example');

function makeMatch(overrides: Partial<Match> = {}): Match {
	const code = parseMatchCode(buildCode('match', 'MATCH123456'));
	if (!code.ok) throw new Error('fixture code is invalid');
	return {
		code: code.value,
		status: 'pending',
		format: 'doubles',
		playedOn: '2026-06-01',
		bestOf: 3,
		scoringType: 'side_out',
		gameTarget: 11,
		winBy: 2,
		scoreCap: null,
		teamA: { side: 'a', players: [sam, alex] },
		teamB: { side: 'b', players: [robin, kit] },
		games: [
			{ number: 1, teamA: 11, teamB: 7 },
			{ number: 2, teamA: 9, teamB: 11 },
			{ number: 3, teamA: 11, teamB: 5 }
		],
		viewerSide: null,
		viewerDecision: 'none',
		canDispute: false,
		canWithdrawDispute: false,
		confirmedBySide: null,
		createdAt: '2026-06-01T18:00:00Z',
		event: null,
		club: null,
		sentByApp: null,
		anotherMatch: false,
		voidDispute: null,
		viewerState: null,
		...overrides
	};
}

describe('gameWinner', () => {
	it('names the side with more points', () => {
		expect(gameWinner({ teamA: 11, teamB: 3 })).toBe('a');
		expect(gameWinner({ teamA: 3, teamB: 11 })).toBe('b');
	});
	it('is null for a tie', () => {
		expect(gameWinner({ teamA: 7, teamB: 7 })).toBeNull();
	});
});

describe('gamesWon and winner', () => {
	it('counts games per side', () => {
		expect(gamesWon(makeMatch())).toEqual({ a: 2, b: 1 });
	});

	it('names the winner of a best of 3', () => {
		expect(winner(makeMatch())).toBe('a');
	});

	it('names the winner when team B wins', () => {
		const games = [
			{ number: 1, teamA: 3, teamB: 11 },
			{ number: 2, teamA: 4, teamB: 11 }
		];
		expect(winner(makeMatch({ games }))).toBe('b');
	});

	it('is null while the games do not decide the match', () => {
		const games = [{ number: 1, teamA: 11, teamB: 3 }];
		expect(winner(makeMatch({ games, bestOf: 3 }))).toBeNull();
	});

	it('a single game decides a best of 1', () => {
		const games = [{ number: 1, teamA: 11, teamB: 3 }];
		expect(winner(makeMatch({ games, bestOf: 1 }))).toBe('a');
	});

	it('needs three wins in a best of 5', () => {
		const games = [
			{ number: 1, teamA: 11, teamB: 3 },
			{ number: 2, teamA: 11, teamB: 3 },
			{ number: 3, teamA: 3, teamB: 11 }
		];
		expect(winner(makeMatch({ games, bestOf: 5 }))).toBeNull();
		const decided = [...games, { number: 4, teamA: 11, teamB: 9 }];
		expect(winner(makeMatch({ games: decided, bestOf: 5 }))).toBe('a');
	});
});

describe('isPending', () => {
	it.each([
		['pending', true],
		['confirmed', false],
		['disputed', false],
		['voided', false]
	] as const)('%s -> %s', (status, expected) => {
		expect(isPending(makeMatch({ status }))).toBe(expected);
	});
});

describe('otherSide', () => {
	it('flips a side', () => {
		expect(otherSide('a')).toBe('b');
		expect(otherSide('b')).toBe('a');
	});
});

describe('needsViewerConfirmation and waitingOnOtherTeam', () => {
	const viewer = (
		status: Match['status'],
		viewerSide: Match['viewerSide'],
		confirmedBySide: Match['confirmedBySide']
	) => makeMatch({ status, viewerSide, confirmedBySide });

	it('needs the player when their team has not confirmed a pending match', () => {
		const match = viewer('pending', 'a', { a: false, b: true });
		expect(needsViewerConfirmation(match)).toBe(true);
		expect(waitingOnOtherTeam(match)).toBe(false);
		expect(needsViewerConfirmation(viewer('pending', 'b', { a: false, b: false }))).toBe(true);
	});

	it("waits on the other team once the player's team has confirmed", () => {
		const match = viewer('pending', 'a', { a: true, b: false });
		expect(needsViewerConfirmation(match)).toBe(false);
		expect(waitingOnOtherTeam(match)).toBe(true);
		expect(waitingOnOtherTeam(viewer('pending', 'b', { a: false, b: true }))).toBe(true);
	});

	it('is neither when the match is not pending or the player did not play', () => {
		for (const status of ['confirmed', 'disputed', 'voided'] as const) {
			const match = viewer(status, 'a', { a: false, b: false });
			expect(needsViewerConfirmation(match)).toBe(false);
			expect(waitingOnOtherTeam(match)).toBe(false);
		}
		const outsider = viewer('pending', null, null);
		expect(needsViewerConfirmation(outsider)).toBe(false);
		expect(waitingOnOtherTeam(outsider)).toBe(false);
	});
});

/** Where a match can come from besides its players: an Event, a Club or an app. */
const SOURCES: [string, Partial<Match>][] = [
	['an Event', { event: { code: 'E-TEST-0001', name: 'Test League', organizer: 'G-TEST-0001' } }],
	['a Club', { club: { code: 'C-TEST-0001', name: 'Test Court Club' } }],
	['an app', { sentByApp: { name: 'Marigold Match Desk' } }],
	['an app with no name', { sentByApp: { name: '' } }]
];

describe('isSelfReported', () => {
	it('is true only with no Event, no Club and no app', () => {
		expect(isSelfReported(makeMatch())).toBe(true);
	});

	it.each(SOURCES)('is false with %s', (_name, source) => {
		expect(isSelfReported(makeMatch(source))).toBe(false);
	});
});

describe('a report an organizer or an app confirmed', () => {
	const report = (overrides: Partial<Match> = {}) =>
		makeMatch({
			status: 'confirmed',
			viewerSide: 'a',
			confirmedBySide: { a: false, b: true },
			viewerState: 'needs-you',
			...overrides
		});

	it('needs the player while their team has not confirmed and the backend says needs-you', () => {
		expect(needsViewerConfirmation(report())).toBe(true);
		expect(needsViewerConfirmation(report({ confirmedBySide: { a: false, b: false } }))).toBe(true);
		expect(needsViewerConfirmation(report({ viewerSide: 'b' }))).toBe(false);
	});

	it('asks nothing in any other state, as from an older backend', () => {
		for (const viewerState of ['confirmed', 'on-hold', null] as const) {
			expect(needsViewerConfirmation(report({ viewerState }))).toBe(false);
		}
	});

	it('asks nothing once their team confirmed, when needs-you is for a vouch', () => {
		expect(needsViewerConfirmation(report({ confirmedBySide: { a: true, b: true } }))).toBe(false);
	});

	it.each(SOURCES)('asks for no confirmation on a held match with %s', (_name, source) => {
		expect(needsViewerConfirmation(report(source))).toBe(false);
		expect(awaitsTeams(report(source))).toBe(false);
	});

	it('awaits the teams until both confirmed, whoever asks', () => {
		expect(awaitsTeams(report())).toBe(true);
		expect(awaitsTeams(report({ viewerSide: 'b', viewerState: 'confirmed' }))).toBe(true);
		expect(awaitsTeams(report({ confirmedBySide: { a: true, b: false } }))).toBe(true);
		expect(awaitsTeams(report({ confirmedBySide: { a: true, b: true } }))).toBe(false);
	});

	it('awaits no team when the match is not confirmed, or who confirmed is not known', () => {
		for (const status of ['pending', 'disputed', 'voided'] as const) {
			expect(awaitsTeams(report({ status }))).toBe(false);
		}
		expect(awaitsTeams(report({ viewerSide: null, confirmedBySide: null }))).toBe(false);
	});
});

describe('sideOf', () => {
	it('finds a player on either team by their code', () => {
		const match = makeMatch();
		expect(sideOf(match, sam.code)).toBe('a');
		expect(sideOf(match, kit.code)).toBe('b');
	});

	it("is null for a player who did not play, whatever the viewer's side", () => {
		const other = player('ZZZ1111', 'Other Example');
		expect(sideOf(makeMatch({ viewerSide: 'a' }), other.code)).toBeNull();
	});
});
