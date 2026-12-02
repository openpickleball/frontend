import { describe, expect, it } from 'vitest';
import { PRIVACY_ROWS, checkDetails, privacyNote } from './settings.js';

describe('PRIVACY_ROWS', () => {
	it('lists each privacy setting once, player search last', () => {
		const keys = PRIVACY_ROWS.map((row) => row.key);
		expect(new Set(keys).size).toBe(8);
		expect(keys).toEqual([
			'match_history',
			'stats',
			'rating_history',
			'home_club',
			'city_region',
			'gender_division',
			'age_group',
			'search'
		]);
		expect(PRIVACY_ROWS.slice(-3).map((row) => row.label)).toEqual([
			'Gender division',
			'Age group',
			'Player search'
		]);
	});
});

describe('privacyNote', () => {
	const DIVISION = "Men's or women's. Hiding it doesn't hide a rating in men's or women's doubles.";
	const BANDS = '18+, 35+, 50+ or 65+, never your exact age.';
	const UNDER_18 = 'You have no age group until you turn 18. This choice applies from then.';

	it('says which matches others see, only while match history is shown', () => {
		expect(privacyNote('match_history', true, false)).toBe(
			'Other signed-in players see your confirmed matches.'
		);
		expect(privacyNote('match_history', false, false)).toBeNull();
	});

	it("says the gender division doesn't hide a men's or women's doubles rating, either way", () => {
		for (const shown of [true, false]) {
			for (const locked of [true, false]) {
				expect(privacyNote('gender_division', shown, locked)).toBe(DIVISION);
			}
		}
	});

	it('names the age groups, never the age, for a player whose name is not locked', () => {
		expect(privacyNote('age_group', true, false)).toBe(BANDS);
		expect(privacyNote('age_group', false, false)).toBe(BANDS);
	});

	it('says a player aged 13 to 17 has no age group yet, and the choice applies from 18', () => {
		expect(privacyNote('age_group', true, true)).toBe(UNDER_18);
		expect(privacyNote('age_group', false, true)).toBe(UNDER_18);
	});

	it('says a player can still be added by code, and that the profile opens by code when in search', () => {
		expect(privacyNote('search', true, false)).toBe(
			'Other players can still add you to a match by your OPEN Code, and your profile still opens by code.'
		);
		expect(privacyNote('search', false, false)).toBe(
			'Other players can still add you to a match by your OPEN Code.'
		);
	});

	it('says a player aged 13 to 17 stays out of search until 18', () => {
		expect(privacyNote('search', false, true)).toBe(
			'You stay out of search until you turn 18. Other players can still add you to a match by your OPEN Code.'
		);
	});

	it('has no note for the other settings', () => {
		for (const key of ['stats', 'rating_history', 'home_club', 'city_region'] as const) {
			expect(privacyNote(key, true, false)).toBeNull();
		}
	});
});

describe('checkDetails', () => {
	const filled = {
		birth_month: '6',
		birth_year: ' 1990 ',
		gender_division: 'womens',
		first_name: '  Fern ',
		last_name: ' Mock  '
	};

	it('gives the backend body for filled details', () => {
		expect(checkDetails(filled)).toEqual({
			ok: true,
			value: {
				birth_month: 6,
				birth_year: 1990,
				gender_division: 'womens',
				first_name: 'Fern',
				last_name: 'Mock'
			}
		});
	});

	it("asks for every field with the backend's messages", () => {
		expect(
			checkDetails({
				birth_month: '',
				birth_year: '',
				gender_division: '',
				first_name: ' ',
				last_name: ''
			})
		).toEqual({
			ok: false,
			errors: {
				birth_month: 'Enter your birth month.',
				birth_year: 'Enter your birth year.',
				gender_division: 'Choose a gender division.',
				first_name: 'Enter your first name.',
				last_name: 'Enter your last name.'
			}
		});
	});

	it("checks the year with signup's rule, so a typo never reaches the backend", () => {
		const year = (birth_year: string) => {
			const result = checkDetails({ ...filled, birth_year });
			return result.ok ? null : result.errors.birth_year;
		};
		expect(year('2206')).toBe('Enter a birth year that has passed.');
		expect(year('20010')).toBe('Enter a birth year that has passed.');
		expect(year(String(new Date().getFullYear() + 1))).toBe('Enter a birth year that has passed.');
		expect(year('1899')).toBe('Enter a birth year of 1900 or later.');
		expect(year('19x0')).toBe('Enter your birth year.');
		expect(year('1990')).toBeNull();
	});

	it("checks the names with signup's limits and messages", () => {
		expect(checkDetails({ ...filled, first_name: 'Q'.repeat(61), last_name: 'M' }).ok).toBe(true);
		expect(checkDetails({ ...filled, first_name: 'Q'.repeat(62) })).toEqual({
			ok: false,
			errors: { first_name: 'Your first name can be at most 61 characters.' }
		});
		// "First Last" fits in 64 characters, the space included.
		expect(
			checkDetails({ ...filled, first_name: 'Q'.repeat(40), last_name: 'M'.repeat(23) }).ok
		).toBe(true);
		expect(
			checkDetails({ ...filled, first_name: 'Q'.repeat(40), last_name: 'M'.repeat(24) })
		).toEqual({
			ok: false,
			errors: { last_name: 'Your first and last name together can be at most 63 characters.' }
		});
	});
});
