import { describe, expect, it } from 'vitest';
import { answer, none, stands } from './group-standing-testing.js';
import { GROUPS_NOTE, groupParts, hasStanding } from './group-standing.js';
import type { GroupStanding } from './types.js';

// The words for your age group and division (frontend#1001), as the approved plan has them. Made-up
// groups and dates.

const NOTHING = none('unavailable');
const UNAVAILABLE = "This isn't available right now.";
const texts = (age: GroupStanding, division: GroupStanding, format: 'doubles' | 'singles') =>
	groupParts(answer(age, division, { format })).map((part) => part.text);

describe('a standing', () => {
	const PLACES = [
		['top_25', 'in the top 25% of'],
		['top_50', 'in the top half of'],
		['middle_or_below', 'around or below the middle of']
	] as const;

	for (const format of ['doubles', 'singles'] as const) {
		it.each(PLACES)(`says %s in both groups, in ${format}`, (standing, place) => {
			expect(texts(stands(standing, '30 to 39'), stands(standing, 'womens'), format)).toEqual([
				`Your ${format} rating is ${place} the 30 to 39 age group.`,
				`Your ${format} rating is ${place} the women's division.`
			]);
		});
	}

	it('has a title for its group, and the date of the chart', () => {
		expect(groupParts(answer(stands('top_25', '30 to 39'), stands('top_50', 'mens')))).toEqual([
			{
				title: 'In your age group',
				standing: true,
				text: 'Your doubles rating is in the top 25% of the 30 to 39 age group.',
				note: 'Compared with the chart of 1 Dec 2026.'
			},
			{
				title: 'In your division',
				standing: true,
				text: "Your doubles rating is in the top half of the men's division.",
				note: 'Compared with the chart of 1 Dec 2026.'
			}
		]);
	});

	it.each(['60 and over', '33 to 71'])('prints the age group as sent: %s', (name) => {
		expect(texts(stands('top_50', name), NOTHING, 'doubles')[0]).toBe(
			`Your doubles rating is in the top half of the ${name} age group.`
		);
	});

	it('says "your division" for a division it does not know', () => {
		expect(texts(NOTHING, stands('top_50', 'made_up'), 'doubles')[1]).toBe(
			'Your doubles rating is in the top half of your division.'
		);
	});

	it('is not available when this version does not know it', () => {
		// A backend newer than the app.
		const unknown = stands('top_10' as GroupStanding['standing'], 'womens');
		const parts = groupParts(answer(unknown, unknown));
		expect(parts).toEqual([
			{ title: 'In your age group', standing: false, text: UNAVAILABLE },
			{ title: 'In your division', standing: false, text: UNAVAILABLE }
		]);
	});
});

describe('a reason', () => {
	const RANKINGS = 'This is for players who appear in rankings.';
	const FEW = 'Not enough players yet to show this without pointing at someone.';
	const settled = (format: string) => `You need a settled ${format} rating to see this.`;
	const recent = (format: string) =>
		`Your ${format} rating is new or just changed. It can be compared after OPEN's next full recalculation.`;

	for (const format of ['doubles', 'singles'] as const) {
		// Beside another reason, so each of the two groups shows its own.
		it.each([
			['under_18', 'This is for players who were 18 or older on January 1.'],
			['not_in_rankings', RANKINGS],
			['detail_hidden', 'This is for players who show their age to other players.'],
			['not_established', settled(format)],
			['provisional', recent(format)],
			['not_enough_players', FEW]
		] as const)(`says %s about the age group, in ${format}`, (reason, text) => {
			expect(texts(none(reason), NOTHING, format)).toEqual([text, UNAVAILABLE]);
		});

		it.each([
			['under_18', 'This is for players aged 18 or older.'],
			['not_in_rankings', RANKINGS],
			['detail_hidden', 'This is for players who show their gender to other players.'],
			['not_established', settled(format)],
			['provisional', recent(format)],
			['not_enough_players', FEW]
		] as const)(`says %s about the division, in ${format}`, (reason, text) => {
			expect(texts(NOTHING, none(reason), format)).toEqual([UNAVAILABLE, text]);
		});
	}

	it.each(['not_in_rankings', 'not_established', 'provisional'] as const)(
		'shows %s once when both groups have it',
		(reason) => {
			const parts = groupParts(answer(none(reason), none(reason)));
			expect(parts).toHaveLength(1);
			expect(parts[0]).toMatchObject({
				title: 'In your age group and division',
				standing: false
			});
		}
	);

	it.each(['under_18', 'detail_hidden', 'not_enough_players', 'unavailable'] as const)(
		'shows %s under each group',
		(reason) => {
			expect(groupParts(answer(none(reason), none(reason))).map((part) => part.title)).toEqual([
				'In your age group',
				'In your division'
			]);
		}
	);

	it('is not available when this version does not know it', () => {
		const unknown = none('made_up' as GroupStanding['reason']);
		expect(texts(unknown, unknown, 'doubles')).toEqual([UNAVAILABLE, UNAVAILABLE]);
	});
});

describe('hasStanding', () => {
	it('is true with one standing or two, and false with reasons only', () => {
		const top = stands('top_25', 'womens');
		expect(hasStanding(answer(NOTHING, top))).toBe(true);
		expect(hasStanding(answer(top, NOTHING))).toBe(true);
		expect(hasStanding(answer(NOTHING, none('provisional')))).toBe(false);
	});

	it('is false with only a standing this version does not know', () => {
		expect(
			hasStanding(answer(NOTHING, stands('top_10' as GroupStanding['standing'], 'womens')))
		).toBe(false);
	});
});

it('says who is counted, and who can see it', () => {
	expect(GROUPS_NOTE).toBe(
		'These compare your rating now with the players counted in a chart that OPEN makes once a month: players aged 18 or older who appear in rankings, show their age or gender to other players, and have a settled rating. Only you can see how you compare with these groups.'
	);
});
