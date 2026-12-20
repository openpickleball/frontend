import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { ALPHABET, buildCode, type MatchCode } from './codes';
import type { Match } from './models';
import { MAX_SEPARATE_FROM, sameScores, sameTeams, withNamed, type Report } from './repeat-match';

/** Four made-up players, so teams often share some. */
const PLAYERS = ['SAM1111', 'AJX1111', 'RBN1111', 'KEN1111'].map((r) => buildCode('player', r));

const team = fc.subarray(PLAYERS, { minLength: 1, maxLength: 2 });
const game = fc.record({ teamA: fc.nat({ max: 15 }), teamB: fc.nat({ max: 15 }) });
const report: fc.Arbitrary<Report> = fc
	.record({ teamA: team, teamB: team, games: fc.array(game, { minLength: 1, maxLength: 5 }) })
	.filter(({ teamA, teamB }) => !teamA.some((code) => teamB.includes(code)))
	.map((value) => ({ ...value, playedOn: '2026-12-18' }));

/** The same match as the other team would write it, with each team's players the other way round. */
const turned = ({ teamA, teamB, playedOn, games }: Report): Report => ({
	teamA: [...teamB].reverse(),
	teamB: [...teamA].reverse(),
	playedOn,
	games: games.map((g) => ({ teamA: g.teamB, teamB: g.teamA }))
});

const matchCode = fc
	.string({ unit: fc.constantFrom(...ALPHABET), minLength: 11, maxLength: 11 })
	.map((random) => buildCode('match', random) as MatchCode);

describe('sameTeams', () => {
	it('gives one answer whichever match comes first, and however each is written', () => {
		fc.assert(
			fc.property(report, report, (one, other) => {
				const answer = sameTeams(one, other);
				expect(sameTeams(other, one)).toBe(answer);
				expect(sameTeams(turned(one), other)).toBe(answer);
				const names = (r: Report) =>
					[r.teamA, r.teamB]
						.map((t) => [...t].sort().join())
						.sort()
						.join('|');
				expect(answer).toBe(names(one) === names(other));
			})
		);
	});
});

describe('sameScores', () => {
	it('is true for a match and the same one written by the other team', () => {
		fc.assert(
			fc.property(report, (one) => {
				expect(sameScores(one, turned(one))).toBe(true);
			})
		);
	});
});

describe('withNamed', () => {
	it('keeps every named code in its place, adds none twice, and never passes the limit', () => {
		fc.assert(
			fc.property(
				fc.uniqueArray(matchCode, { maxLength: MAX_SEPARATE_FROM }),
				fc.array(matchCode, { maxLength: 30 }),
				report,
				(named, earlier, own) => {
					const matches = earlier.map(
						(code) =>
							({
								code,
								teamA: { side: 'a', players: [] },
								teamB: { side: 'b', players: [] },
								games: []
							}) as unknown as Match
					);
					const codes = withNamed(named, matches, own);
					expect(codes.slice(0, named.length)).toEqual(named);
					expect(new Set(codes).size).toBe(codes.length);
					expect(codes).toHaveLength(
						Math.min(MAX_SEPARATE_FROM, new Set([...named, ...earlier]).size)
					);
				}
			)
		);
	});
});
