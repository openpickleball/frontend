import { describe, expect, it } from 'vitest';
import { milestoneCard, milestoneName, milestonesUnlock, nextLine } from './milestones.js';
import { EMPTY, SPARSE, reached } from './milestones-testing.js';
import type { MilestoneKind } from './types.js';

describe('milestoneName', () => {
	it.each<[MilestoneKind, number, string]>([
		['matches', 10, '10 matches'],
		['win_streak', 3, '3 wins in a row'],
		['partners', 5, '5 different partners'],
		['opponents', 10, '10 different opponents'],
		['matches', 1, '1 match'],
		['win_streak', 1, '1 win'],
		['partners', 1, '1 partner'],
		['opponents', 1, '1 opponent']
	])('names %s at %i', (kind, target, name) => {
		expect(milestoneName({ kind, target })).toBe(name);
	});
});

describe('nextLine', () => {
	// The needed numbers are not what is left to the target, to show that nothing is worked out.
	it.each<[MilestoneKind, number, number, string]>([
		['matches', 4, 7, '4 so far, 7 to go.'],
		['partners', 0, 5, '5 to go.'],
		['opponents', 9, 1, '9 so far, 1 to go.'],
		['win_streak', 2, 1, 'Your run now is 2 wins, 1 to go.'],
		['win_streak', 1, 4, 'Your run now is 1 win, 4 to go.'],
		['win_streak', 0, 3, '3 wins to go.'],
		['win_streak', 0, 1, '1 win to go.']
	])('says how far %s is, with %i now', (kind, count, needed, line) => {
		expect(nextLine({ kind, target: 10, count, needed })).toBe(line);
	});
});

describe('milestonesUnlock', () => {
	it.each([
		[EMPTY, 'Your first one shows here after 1 match that counts.'],
		[{ ...EMPTY, minimum: 2 }, 'Your first one shows here after 2 matches that count.'],
		[SPARSE, 'Play 2 more matches that count, and your first one shows here.'],
		[{ ...SPARSE, needed: 1 }, 'Play 1 more match that counts, and your first one shows here.']
	])('says what unlocks the first one: %o', (answer, unlock) => {
		expect(milestonesUnlock(answer)).toEqual({ text: 'No milestones yet.', unlock });
	});
});

describe('milestoneCard', () => {
	it.each<[MilestoneKind, number, string, string, string]>([
		['matches', 10, '10 matches', 'matches-10', '10 matches'],
		['win_streak', 3, '3 wins in a row', 'win-streak-3', '3 wins in a row'],
		['partners', 5, '5 different partners', 'partners-5', '5 different partners'],
		['opponents', 50, '50 different opponents', 'opponents-50', '50 different opponents'],
		['matches', 1, '1 match', 'matches-1', '1 match']
	])('has the words for %s at %i, and no date', (kind, target, name, file, line) => {
		const card = milestoneCard(reached(kind, target));
		expect(card.title).toBe(`Share your milestone: ${name}`);
		expect(card.fileName).toBe(`open-milestone-${file}.png`);
		expect(card.text).toBe(`I reached a milestone on OPEN: ${name}.`);
		expect(card.spec(null)).toMatchObject({
			name: null,
			kicker: 'Milestone',
			figure: String(target),
			description: `Milestone. ${line}. openpb.org`
		});
	});

	it('has the name only when it is given', () => {
		const spec = milestoneCard(reached('matches', 10)).spec('Riley Marsh');
		expect(spec.name).toBe('Riley Marsh');
		expect(spec.description).toBe('Riley Marsh. Milestone. 10 matches. openpb.org');
	});
});
