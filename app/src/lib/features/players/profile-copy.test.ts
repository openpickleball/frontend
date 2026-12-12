import { describe, expect, it } from 'vitest';
import { divisionAndAgeText } from './profile-copy.js';

describe('divisionAndAgeText', () => {
	it('joins the gender and the age with a dot', () => {
		expect(divisionAndAgeText({ genderDivision: 'mens', age: 42 })).toBe('Man · Age 42');
		expect(divisionAndAgeText({ genderDivision: 'womens', age: 67 })).toBe('Woman · Age 67');
	});

	it('shows the gender alone', () => {
		expect(divisionAndAgeText({ genderDivision: 'womens', age: null })).toBe('Woman');
	});

	it('shows the age alone', () => {
		expect(divisionAndAgeText({ genderDivision: null, age: 18 })).toBe('Age 18');
	});

	it('is empty when neither is sent, with no placeholder', () => {
		expect(divisionAndAgeText({ genderDivision: null, age: null })).toBe('');
	});
});
