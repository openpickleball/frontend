import { describe, expect, it } from 'vitest';
import { AppError, type AppErrorKind } from '#lib/api/index.js';
import * as copy from './copy.js';
import type { ScoreChange } from './score-change.js';

// The words of Try a score. Made-up scores and changes.

const ASKED: ScoreChange = {
	format: 'doubles',
	kind: 'league',
	gameTarget: 11,
	winBy: 2,
	bestOf: 3,
	games: [
		{ teamA: 11, teamB: 7 },
		{ teamA: 9, teamB: 11 },
		{ teamA: 11, teamB: 5 }
	],
	outcome: 'estimated',
	change: 0.0213,
	explanation: null,
	unrated: [],
	demonstration: true
};

const failure = (status: number | null, kind: AppErrorKind, retryAfter?: number) =>
	new AppError({ status, kind, code: 'x', message: 'The shared words.', fields: {}, retryAfter });

describe('the change in words', () => {
	it.each([
		[0.0213, '+0.02', 'go up by 0.02'],
		[-0.0187, '−0.02', 'go down by 0.02'],
		[1.5, '+1.50', 'go up by 1.50'],
		[0.0049, 'Under 0.01', 'go up by less than 0.01'],
		[-0.0001, 'Under 0.01', 'go down by less than 0.01'],
		[0, 'No change', 'stay the same']
	])('writes %d as "%s"', (change, figure, does) => {
		expect(copy.changeFigure(change)).toBe(figure);
		expect(copy.changeSentence('doubles', change)).toBe(
			`By our estimate, your Doubles rating would ${does}.`
		);
	});

	it('names the format', () => {
		expect(copy.changeSentence('singles', 0.02)).toContain('your Singles rating');
		expect(copy.scoreIntro('singles')).toBe(
			'Enter a final score to see an estimate of how it would change your Singles rating.'
		);
	});

	it('titles each kind of answer', () => {
		expect(copy.changeTitle('estimated')).toBe('Your estimated change');
		expect(copy.changeTitle('unrated')).toBe('No estimate yet');
		expect(copy.changeTitle('repeat_limit')).toBe('No change');
		expect(copy.changeTitle('not_counted')).toBe('No change');
	});
});

describe('what was asked', () => {
	it('is every game, the kind and the game format', () => {
		expect(copy.askedSentence(ASKED)).toBe(
			'For 11–7, 9–11, 11–5 in a league match, best of 3 games to 11, win by 2, with side-out scoring.'
		);
	});

	it.each([
		['tournament', 'a tournament match'],
		['league', 'a league match'],
		['rec_verified', 'a verified rec play match'],
		['self_reported', 'a self-reported match']
	] as const)('says %s as "%s", and one game', (kind, words) => {
		const one = { ...ASKED, kind, bestOf: 1, gameTarget: 15, winBy: 1, games: [ASKED.games[0]] };
		expect(copy.askedSentence(one)).toBe(
			`For 11–7 in ${words}, one game to 15, win by 1, with side-out scoring.`
		);
	});
});

it('adds to the note for a self-reported match and for singles', () => {
	const note =
		'This is an estimate from pilot ratings, not a promise. The real change can differ: any match rated first changes the starting point, and a later recalculation can too.';
	const both = 'It assumes that both teams confirm the match.';
	const singles = "It hasn't been checked on singles matches yet.";
	expect(copy.changeNote('doubles', 'league')).toBe(note);
	expect(copy.changeNote('doubles', 'self_reported')).toBe(`${note} ${both}`);
	expect(copy.changeNote('singles', 'tournament')).toBe(`${note} ${singles}`);
	expect(copy.changeNote('singles', 'self_reported')).toBe(`${note} ${both} ${singles}`);
});

describe('scoreProblem', () => {
	it('says that a 503 passes', () => {
		expect(copy.scoreProblem(failure(503, 'server'))).toEqual({
			title: "We can't try a score right now.",
			text: 'Someone else may be trying one, or ratings are being recalculated. Try again in a moment.'
		});
	});

	it("uses the chance's words for the rest", () => {
		for (const error of [
			failure(404, 'not_found'),
			failure(429, 'throttled', 20),
			failure(null, 'network'),
			failure(500, 'server'),
			failure(422, 'validation')
		]) {
			expect(copy.scoreProblem(error)).toEqual(copy.problemText(error));
		}
	});
});

it('has no betting words, and never says who won or what the new rating is', () => {
	const built = [
		...[0.02, -0.02, 0.001, 0].map((change) => copy.changeSentence('doubles', change)),
		copy.askedSentence(ASKED),
		copy.scoreIntro('doubles'),
		copy.changeNote('singles', 'self_reported'),
		...Object.values(copy.scoreProblem(failure(503, 'server')))
	];
	for (const text of built) {
		expect(text).not.toMatch(/\b(odds|bets?|betting|wager|favou?rites?|underdogs?|gambl\w*)\b/i);
		expect(text).not.toMatch(/\b(won|lost|new rating)\b/i);
	}
});
