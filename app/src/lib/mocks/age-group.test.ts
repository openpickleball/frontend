import { describe, expect, it } from 'vitest';
import { ageGroup, shownAge } from './player-rules';

// The mock's copies of backend `shown_age()` and `age_group()` (`apps/players/age.py`, ADR 0132).
// The age is counted from the last day of the birth month, on the date at UTC-12. The app never
// works either out.
const ON = new Date(Date.UTC(2026, 10, 30, 23, 0));

describe('shownAge, as backend shown_age', () => {
	it('has no age under 18', () => {
		expect(shownAge(2013, 6, ON)).toBeNull();
		expect(shownAge(2009, 1, ON)).toBeNull();
	});

	it('starts at 18 on the last day of the 18th birthday month', () => {
		expect(shownAge(2008, 11, ON)).toBe(18);
		expect(shownAge(2008, 12, ON)).toBeNull();
	});

	it('changes at 12:00 UTC on the last day of the birth month', () => {
		expect(shownAge(1984, 11, new Date(Date.UTC(2026, 10, 30, 11, 59)))).toBe(41);
		expect(shownAge(1984, 11, new Date(Date.UTC(2026, 10, 30, 12, 0)))).toBe(42);
	});

	it('gives whole years, with no upper limit', () => {
		expect(shownAge(1991, 12, ON)).toBe(34);
		expect(shownAge(1930, 6, ON)).toBe(96);
	});
});

describe('ageGroup, as backend age_group', () => {
	it('has no age group under 18', () => {
		expect(ageGroup(2013, 6, ON)).toBeNull();
		expect(ageGroup(2009, 1, ON)).toBeNull();
	});

	it('starts at 50+ on the last day of the 50th birthday month', () => {
		expect(ageGroup(1976, 11, ON)).toBe('50+');
		expect(ageGroup(1976, 12, ON)).toBeNull();
	});

	it('is 50+ or nothing, with no other group', () => {
		expect(ageGroup(2008, 11, ON)).toBeNull();
		expect(ageGroup(1991, 11, ON)).toBeNull();
		expect(ageGroup(1977, 1, ON)).toBeNull();
		expect(ageGroup(1976, 6, ON)).toBe('50+');
		expect(ageGroup(1961, 6, ON)).toBe('50+');
		expect(ageGroup(1930, 6, ON)).toBe('50+');
	});
});
