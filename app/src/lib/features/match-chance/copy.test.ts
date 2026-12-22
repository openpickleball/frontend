import { describe, expect, it } from 'vitest';
import { AppError, type AppErrorKind } from '#lib/api/index.js';
import { MFA_REQUIRED, MFA_REQUIRED_MESSAGE } from '#lib/api/index.js';
import * as copy from './copy.js';

const failure = (
	status: number | null,
	kind: AppErrorKind,
	more: { code?: string; message?: string; retryAfter?: number } = {}
) => new AppError({ status, kind, code: 'x', message: 'The shared words.', fields: {}, ...more });

describe('the answer in words', () => {
	it('says whose chance it is', () => {
		expect(copy.chanceSentence('doubles', 62)).toBe(
			'Your team has an estimated 62% chance to win.'
		);
		expect(copy.chanceSentence('singles', 62)).toBe('You have an estimated 62% chance to win.');
	});

	it('says the game format it was asked for', () => {
		expect(copy.gameSentence({ bestOf: 1, gameTarget: 11, winBy: 2 })).toBe(
			'For one game to 11, win by 2, with side-out scoring.'
		);
		expect(copy.gameSentence({ bestOf: 3, gameTarget: 15, winBy: 1 })).toBe(
			'For the best of 3 games to 15, win by 1, with side-out scoring.'
		);
	});

	it('adds to the note for singles only', () => {
		expect(copy.noteSentences('singles')).toBe(
			`${copy.noteSentences('doubles')} It hasn't been checked on singles matches yet.`
		);
	});

	it('names who has no rating', () => {
		const say = (you: boolean, names: string[]) => copy.unratedSentence('doubles', you, names);
		const end = 'An estimate needs a rating for every player.';
		expect(say(false, ['Ada Finch'])).toBe(`Ada Finch has no Doubles rating yet. ${end}`);
		expect(say(true, [])).toBe(`You have no Doubles rating yet. ${end}`);
		expect(say(true, ['Ada Finch'])).toBe(`You and Ada Finch have no Doubles rating yet. ${end}`);
		expect(say(true, ['Ada Finch', 'Bo Reed'])).toBe(
			`You, Ada Finch and Bo Reed have no Doubles rating yet. ${end}`
		);
		expect(copy.unratedSentence('singles', true, [])).toContain('no Singles rating yet');
	});
});

describe('problemText', () => {
	it('says a player can not be found for a 404, and not which', () => {
		expect(copy.problemText(failure(404, 'not_found'))).toEqual({
			title: "We can't estimate this match.",
			text: "One of the players can't be found, or their account isn't active. Check who you picked."
		});
	});

	it('says to try later for a 503', () => {
		expect(copy.problemText(failure(503, 'server'))).toEqual({
			title: "Estimates aren't available right now.",
			text: 'Try again later.'
		});
	});

	it('says how long to wait after a 429', () => {
		expect(copy.problemText(failure(429, 'throttled', { retryAfter: 20 })).text).toBe(
			'Try again in 20 seconds.'
		);
		expect(copy.problemText(failure(429, 'throttled')).text).toBe('Try again in a minute.');
	});

	it("uses the app's shared words for the rest", () => {
		expect(copy.problemText(failure(null, 'network')).text).toBe('The shared words.');
		expect(copy.problemText(failure(500, 'server')).text).toBe('The shared words.');
		expect(
			copy.problemText(
				failure(403, 'forbidden', { code: MFA_REQUIRED, message: MFA_REQUIRED_MESSAGE })
			).text
		).toBe(MFA_REQUIRED_MESSAGE);
	});

	it('never shows the match permission text for another 403, or the text of a 422', () => {
		const wait = 'Something went wrong on our side. Wait a moment, then try again.';
		expect(copy.problemText(failure(403, 'forbidden')).text).toBe(wait);
		expect(copy.problemText(failure(422, 'validation')).text).toBe(wait);
	});
});

it('has no betting words, in any string', () => {
	const strings = Object.values(copy).flatMap((value) =>
		typeof value === 'string' ? [value] : typeof value === 'object' ? Object.values(value) : []
	);
	const built = [
		copy.chanceSentence('doubles', 62),
		copy.chanceSentence('singles', 62),
		copy.gameSentence({ bestOf: 1, gameTarget: 11, winBy: 2 }),
		copy.noteSentences('singles'),
		copy.unratedSentence('doubles', true, ['Ada Finch']),
		copy.noRating('doubles')
	];
	expect(strings.length).toBeGreaterThan(8);
	for (const text of [...strings, ...built]) {
		expect(text).not.toMatch(/\b(odds|bets?|betting|wager|favou?rites?|underdogs?|gambl\w*)\b/i);
	}
});
