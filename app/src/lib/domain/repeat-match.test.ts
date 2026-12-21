import { describe, expect, it } from 'vitest';
import { buildCode, type MatchCode, type PlayerCode } from './codes';
import type { Match } from './models';
import {
	MAX_SEPARATE_FROM,
	askCap,
	askNow,
	isEarlierReport,
	orderEarlier,
	reportOf,
	sameScores,
	sameTeams,
	withNamed,
	type Report
} from './repeat-match';

// Made-up players.
const [a1, a2, b1, b2, other] = ['SAM1111', 'AJX1111', 'RBN1111', 'KEN1111', 'WNN1111'].map(
	(random) => buildCode('player', random) as PlayerCode
);
const matchCode = (n: number) =>
	buildCode('match', `MAT1111${String(n).padStart(4, 'A').replaceAll('0', 'A')}`) as MatchCode;

const own: Report = {
	teamA: [a1, a2],
	teamB: [b1, b2],
	playedOn: '2026-12-18',
	games: [
		{ teamA: 11, teamB: 7 },
		{ teamA: 11, teamB: 9 }
	]
};

const player = (code: PlayerCode | null) => ({ code, displayName: 'Sam Example' });

function match(overrides: Partial<Match> = {}): Match {
	return {
		code: matchCode(1),
		status: 'pending',
		format: 'doubles',
		playedOn: own.playedOn,
		bestOf: 3,
		scoringType: 'side_out',
		gameTarget: 11,
		winBy: 2,
		scoreCap: null,
		teamA: { side: 'a', players: [player(a1), player(a2)] },
		teamB: { side: 'b', players: [player(b1), player(b2)] },
		games: own.games.map((game, index) => ({ number: index + 1, ...game })),
		viewerSide: 'a',
		viewerDecision: 'none',
		canDispute: false,
		canWithdrawDispute: false,
		confirmedBySide: null,
		createdAt: '2026-12-18T18:00:00Z',
		event: null,
		club: null,
		sentByApp: null,
		anotherMatch: false,
		voidDispute: null,
		viewerState: 'waiting',
		...overrides
	};
}

describe('sameTeams', () => {
	it('is true for the two teams in either order, with the players in any order', () => {
		expect(sameTeams(own, { teamA: [a2, a1], teamB: [b1, b2] })).toBe(true);
		expect(sameTeams(own, { teamA: [b2, b1], teamB: [a1, a2] })).toBe(true);
	});

	it('is false when one player differs, or the pairs do', () => {
		expect(sameTeams(own, { teamA: [a1, other], teamB: [b1, b2] })).toBe(false);
		expect(sameTeams(own, { teamA: [a1, b1], teamB: [a2, b2] })).toBe(false);
		expect(sameTeams(own, { teamA: [a1], teamB: [b1] })).toBe(false);
	});

	it('is false with a player whose code is hidden', () => {
		const hidden = { teamA: [a1, null], teamB: [b1, b2] };
		expect(sameTeams(own, hidden)).toBe(false);
		expect(sameTeams(hidden, hidden)).toBe(false);
	});
});

describe('sameScores', () => {
	it("compares the games from the same team's side", () => {
		const swapped = {
			teamA: [b1, b2],
			teamB: [a1, a2],
			games: own.games.map((g) => ({ teamA: g.teamB, teamB: g.teamA }))
		};
		expect(sameScores(own, own)).toBe(true);
		expect(sameScores(own, swapped)).toBe(true);
		expect(sameScores(own, { ...swapped, games: own.games })).toBe(false);
	});

	it('is false for other scores, another order of games and another number of games', () => {
		const games = [
			[{ teamA: 11, teamB: 7 }],
			[...own.games].reverse(),
			[own.games[0], { teamA: 11, teamB: 8 }]
		];
		for (const other of games) expect(sameScores(own, { ...own, games: other })).toBe(false);
	});
});

describe('isEarlierReport', () => {
	it('is true for a report by players of the same teams on the same date, whatever its scores', () => {
		expect(isEarlierReport(match(), own)).toBe(true);
		expect(
			isEarlierReport(
				match({ games: [{ number: 1, teamA: 3, teamB: 11 }], status: 'disputed' }),
				own
			)
		).toBe(true);
	});

	it.each<[string, Partial<Match>]>([
		['voided', { status: 'voided' }],
		['on another date', { playedOn: '2026-12-17' }],
		['with other teams', { teamA: { side: 'a', players: [player(a1), player(other)] } }],
		['of an Event', { event: { code: 'E-1', name: 'Made-up League', organizer: 'O-1' } }],
		['of a Club', { club: { code: 'C-1', name: 'Made-up Club' } }],
		['an app sent', { sentByApp: { name: '' } }]
	])('is false for a match %s', (_, overrides) => {
		expect(isEarlierReport(match(overrides), own)).toBe(false);
	});
});

const exact = (n: number, createdAt = '2026-12-18T12:00:00Z') =>
	match({ code: matchCode(n), createdAt });
const near = (n: number, createdAt = '2026-12-18T12:00:00Z') =>
	match({ code: matchCode(n), createdAt, games: [{ number: 1, teamA: 11, teamB: 2 }] });

describe('askCap', () => {
	it('leaves room for what the match can still name', () => {
		expect(askCap([])).toBe(MAX_SEPARATE_FROM);
		const named = [1, 2, 3, 4, 5, 6, 7].map(matchCode);
		expect(askCap(named)).toBe(MAX_SEPARATE_FROM - 7);
	});

	it('keeps the whole limit once nothing more can be named', () => {
		const full = Array.from({ length: MAX_SEPARATE_FROM }, (_, i) => matchCode(i + 1));
		expect(askCap(full)).toBe(MAX_SEPARATE_FROM);
	});
});

describe('askNow', () => {
	const [m1, m2, m3] = [1, 2, 3].map(matchCode);

	it('asks about nothing when the read found nothing', () => {
		expect(askNow([m1], [], [])).toEqual([]);
	});

	it('keeps the ones left when some are gone and nothing is new', () => {
		expect(askNow([m1, m2], [m2], [])).toEqual([m2]);
	});

	it('asks about what was found when it holds one the question did not show', () => {
		expect(askNow([m1], [m3], [])).toEqual([m3]);
		expect(askNow([m1], [m3, m1], [])).toEqual([m3, m1]);
	});

	it('gives the question itself when the read changes nothing it asks about', () => {
		const shown = Array.from({ length: MAX_SEPARATE_FROM }, (_, i) => matchCode(i + 1));
		const there = [...shown, matchCode(MAX_SEPARATE_FROM + 1)];
		expect(askNow(shown, there, [])).toEqual(shown);
		expect(askNow([m1, m2], [m2, m1], [])).toEqual([m1, m2]);
	});

	it('keeps the whole limit for a question when the match already names 10 or more', () => {
		const named = Array.from({ length: MAX_SEPARATE_FROM }, (_, i) => matchCode(i + 20));
		const there = Array.from({ length: 12 }, (_, i) => matchCode(i + 40));
		expect(askNow([m1], there, named)).toEqual(there.slice(0, MAX_SEPARATE_FROM));
		expect(askNow([m1], [m1], named)).toEqual([m1]);
		expect(askNow([m1], [], named)).toEqual([]);
	});

	it('leaves out the reports the match already names', () => {
		const named = [m2];
		expect(askNow([m1], [m2, m1], named)).toEqual([m1]);
		expect(askNow([m1], [m2], named)).toEqual([]);
		expect(askNow([m1], [m2, m3], named)).toEqual([m3]);
	});

	it('caps what it asks about by what the match can still name', () => {
		const named = [4, 5, 6, 7, 8, 9, 10].map(matchCode);
		const there = [11, 12, 13, 14].map(matchCode);
		expect(askNow([m1], there, named)).toEqual(there.slice(0, 3));
	});
});

describe('withNamed', () => {
	it('adds the codes to the ones already named, which stay first', () => {
		expect(withNamed([matchCode(9)], [matchCode(1), matchCode(2)])).toEqual([
			matchCode(9),
			matchCode(1),
			matchCode(2)
		]);
	});

	it('never lists a code twice', () => {
		expect(withNamed([matchCode(1)], [matchCode(1), matchCode(2)])).toEqual([
			matchCode(1),
			matchCode(2)
		]);
	});

	it('stops at the limit', () => {
		const codes = Array.from({ length: 12 }, (_, n) => matchCode(n + 11));
		expect(withNamed([matchCode(1)], codes)).toEqual([matchCode(1), ...codes.slice(0, 9)]);
		expect(MAX_SEPARATE_FROM).toBe(10);
	});
});

describe('orderEarlier', () => {
	it('puts the ones with the same scores first, then the newest', () => {
		const earlier = [
			near(1, '2026-12-18T10:00:00Z'),
			near(2, '2026-12-18T20:00:00Z'),
			exact(3, '2026-12-18T09:00:00Z'),
			exact(4, '2026-12-18T11:00:00Z')
		];
		expect(orderEarlier(earlier, own).map((m) => m.code)).toEqual([4, 3, 2, 1].map(matchCode));
	});
});

describe('reportOf', () => {
	it('gives a match in the shape the rules compare', () => {
		expect(reportOf(match())).toEqual({
			...own,
			games: [
				{ number: 1, teamA: 11, teamB: 7 },
				{ number: 2, teamA: 11, teamB: 9 }
			]
		});
	});
});
