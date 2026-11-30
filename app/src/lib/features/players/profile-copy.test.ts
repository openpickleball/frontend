import { describe, expect, it } from 'vitest';
import { divisionAndAgeText } from './profile-copy.js';

describe('divisionAndAgeText', () => {
	it('joins the division and the age group with a dot', () => {
		expect(divisionAndAgeText({ genderDivision: 'mens', ageGroup: '35+' })).toBe(
			"Men's division · Age group 35+"
		);
		expect(divisionAndAgeText({ genderDivision: 'womens', ageGroup: '65+' })).toBe(
			"Women's division · Age group 65+"
		);
	});

	it('shows the division alone', () => {
		expect(divisionAndAgeText({ genderDivision: 'womens', ageGroup: null })).toBe(
			"Women's division"
		);
	});

	it('shows the age group alone', () => {
		expect(divisionAndAgeText({ genderDivision: null, ageGroup: '18+' })).toBe('Age group 18+');
	});

	it('is empty when neither is sent, with no placeholder', () => {
		expect(divisionAndAgeText({ genderDivision: null, ageGroup: null })).toBe('');
	});
});
