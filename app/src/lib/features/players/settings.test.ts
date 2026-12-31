import { describe, expect, it } from 'vitest';
import { PRIVACY_ROWS, checkDetails, lockedOff, privacyNote, privacyRows } from './settings.js';

describe('PRIVACY_ROWS', () => {
	it('lists each privacy setting once, player search last, with none of the retired ones', () => {
		const keys = PRIVACY_ROWS.map((row) => row.key);
		expect(new Set(keys).size).toBe(7);
		expect(keys).toEqual([
			'picture',
			'stats',
			'club',
			'city_region',
			'gender_division',
			'age_group',
			'search'
		]);
		expect(PRIVACY_ROWS.slice(-3).map((row) => row.label)).toEqual([
			'Gender',
			'Age',
			'Player search'
		]);
		expect(PRIVACY_ROWS[0]).toEqual({ key: 'picture', label: 'Profile picture' });
		expect(PRIVACY_ROWS[2]).toEqual({ key: 'club', label: 'Clubs' });
	});
});

describe('privacyRows', () => {
	it('lists Profile picture only when the player has a picture or may add one', () => {
		expect(privacyRows(true)).toEqual(PRIVACY_ROWS);
		expect(privacyRows(false).map((row) => row.key)).toEqual([
			'stats',
			'club',
			'city_region',
			'gender_division',
			'age_group',
			'search'
		]);
	});
});

describe('lockedOff', () => {
	it('locks the six settings the backend locks before 18, only while they are off', () => {
		const locked = [
			'search',
			'city_region',
			'gender_division',
			'ranking',
			'picture',
			'club'
		] as const;
		for (const key of locked) {
			expect(lockedOff(key, false, true)).toBe(true);
			// Narrowing always works, and an adult is never locked.
			expect(lockedOff(key, true, true)).toBe(false);
			expect(lockedOff(key, false, false)).toBe(false);
		}
	});

	it('leaves every other setting free', () => {
		for (const key of ['stats', 'age_group', 'area_ranking'] as const) {
			expect(lockedOff(key, false, true)).toBe(false);
		}
	});
});

describe('privacyNote', () => {
	const DIVISION =
		"Man or woman. Hiding it also hides your mixed, men's and women's doubles ratings on your profile. Rankings follow your ranking settings.";
	const BY_GENDER =
		'While this is hidden, the community chart by gender leaves you out, from its next update.';
	const DIVISION_LOCKED =
		"Man or woman. You can show it from age 18. While it is hidden, so are your mixed, men's and women's doubles ratings.";
	const AGE =
		'Your age in years, never your birth month or year. While this is hidden, the community chart by age leaves you out, from its next update.';
	const UNDER_18 =
		"Other players can't see your age until you turn 18. This choice applies from then.";

	it('says hiding the gender also hides the doubles category ratings', () => {
		expect(privacyNote('gender_division', true, false)).toBe(`${DIVISION} ${BY_GENDER}`);
		expect(privacyNote('gender_division', false, false)).toBe(`${DIVISION} ${BY_GENDER}`);
		// A player aged 13 to 17 may still hide a gender they show, and is never in community stats.
		expect(privacyNote('gender_division', true, true)).toBe(DIVISION);
	});

	it('says a player aged 13 to 17 keeps the gender hidden until 18', () => {
		expect(privacyNote('gender_division', false, true)).toBe(DIVISION_LOCKED);
	});

	it('says a player aged 13 to 17 keeps the picture hidden until 18', () => {
		expect(privacyNote('picture', false, true)).toBe(
			'You can show your profile picture from age 18.'
		);
		expect(privacyNote('picture', true, true)).toBeNull();
		expect(privacyNote('picture', false, false)).toBeNull();
	});

	it('says a player aged 13 to 17 keeps the city and region hidden until 18', () => {
		expect(privacyNote('city_region', false, true)).toBe(
			'You can show your city and region from age 18.'
		);
		expect(privacyNote('city_region', true, true)).toBeNull();
	});

	it('says hiding the city and region leaves an adult out of the community chart by state', () => {
		expect(privacyNote('city_region', false, false)).toBe(
			'While this is hidden, the community chart by state will leave you out.'
		);
		expect(privacyNote('city_region', true, false)).toContain(
			'While this is hidden, the community chart by state will leave you out.'
		);
	});

	it('says that a shown city and region also finds an adult in player search', () => {
		const line = "While you're in player search, other players can also find you by them.";
		expect(privacyNote('city_region', true, false)).toContain(line);
		expect(privacyNote('city_region', false, false)).not.toContain(line);
		expect(privacyNote('city_region', true, true)).toBeNull();
	});

	it('says the age is in years, never the birth month or year, for a player whose name is not locked', () => {
		expect(privacyNote('age_group', true, false)).toBe(AGE);
		expect(privacyNote('age_group', false, false)).toBe(AGE);
	});

	it('says no other player sees the age of a player aged 13 to 17, and the choice applies from 18', () => {
		expect(privacyNote('age_group', true, true)).toBe(UNDER_18);
		expect(privacyNote('age_group', false, true)).toBe(UNDER_18);
	});

	it('says a player can still be added by code, and that the profile opens by code when in search', () => {
		expect(privacyNote('search', true, false)).toContain(
			'Other players can still add you to a match by your OPEN Code, and your profile still opens by code.'
		);
		expect(privacyNote('search', false, false)).toContain(
			'Other players can still add you to a match by your OPEN Code.'
		);
	});

	it('says that player search also decides on the member lists and rankings of clubs and not on their matches, to an adult only', () => {
		const line =
			"It also decides whether you can be in your clubs' lists of members and their rankings. It doesn't change clubs' lists of matches.";
		expect(privacyNote('search', true, false)).toContain(line);
		expect(privacyNote('search', false, false)).toContain(line);
		expect(privacyNote('search', true, true)).not.toContain(line);
		expect(privacyNote('search', false, true)).not.toContain(line);
		expect(privacyNote('search', true, true)).not.toMatch(/lists of matches/);
	});

	it('says that Clubs covers every club, the member lists and, to an adult, their rankings and matches', () => {
		const SHOWN =
			"Your home club and every other club you're in. While you're in player search, you're also in each club's list of members.";
		const RANKED =
			"If you also appear in rankings, you can be in each club's rankings, with your rating.";
		const MATCHES =
			"Your confirmed matches can be in clubs' lists of matches, also at clubs you're not in, if every player in them shows their clubs.";
		expect(privacyNote('club', true, false)).toBe(`${SHOWN} ${RANKED} ${MATCHES}`);
		expect(privacyNote('club', true, true)).toBe(SHOWN);
		expect(privacyNote('club', false, false)).toBe(
			"You're in no club's list of members, rankings or matches."
		);
		expect(privacyNote('club', false, true)).toBe('You can show your clubs from age 18.');
	});

	it('says a player aged 13 to 17 stays out of search until 18', () => {
		expect(privacyNote('search', false, true)).toBe(
			'You can be in player search from age 18. Other players can still add you to a match by your OPEN Code.'
		);
	});

	it('has no note for the stats', () => {
		expect(privacyNote('stats', true, false)).toBeNull();
	});
});

describe('checkDetails', () => {
	const filled = {
		birth_month: '6',
		birth_year: ' 1990 ',
		gender_division: 'womens',
		first_name: '  Fern ',
		last_name: ' Mock  ',
		estimated_rating: ''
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

	it('adds the estimate as the text typed, and no key for an empty one', () => {
		const body = (estimated_rating: string) => {
			const result = checkDetails({ ...filled, estimated_rating });
			return result.ok ? result.value : null;
		};
		expect(body(' 3.50 ')?.estimated_rating).toBe('3.50');
		expect(body('3')?.estimated_rating).toBe('3');
		expect(body('  ')).not.toHaveProperty('estimated_rating');
	});

	it('refuses a wrong estimate, alongside the other fields', () => {
		expect(checkDetails({ ...filled, first_name: '', estimated_rating: '3.255' })).toEqual({
			ok: false,
			errors: {
				first_name: 'Enter your first name.',
				estimated_rating: 'Enter at most two decimal places.'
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
				last_name: '',
				estimated_rating: ' '
			})
		).toEqual({
			ok: false,
			errors: {
				birth_month: 'Enter your birth month.',
				birth_year: 'Enter your birth year.',
				gender_division: 'Choose a gender.',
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
