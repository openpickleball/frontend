import { describe, expect, it } from 'vitest';
import { ageGroup } from './player-rules';

// The mock's copy of backend `age_group()` (`apps/players/age.py`, ADR 0080). The age is counted
// from the last day of the birth month, on the date at UTC-12. The app never works this out.
const ON = new Date(Date.UTC(2026, 10, 30, 23, 0));

describe('ageGroup, as backend age_group', () => {
	it('has no age group under 18', () => {
		expect(ageGroup(2013, 6, ON)).toBeNull();
		expect(ageGroup(2009, 1, ON)).toBeNull();
	});

	it('starts at 18+ on the last day of the 18th birthday month', () => {
		expect(ageGroup(2008, 11, ON)).toBe('18+');
		expect(ageGroup(2008, 12, ON)).toBeNull();
	});

	it('gives the highest band reached', () => {
		expect(ageGroup(1992, 6, ON)).toBe('18+');
		expect(ageGroup(1991, 11, ON)).toBe('35+');
		expect(ageGroup(1977, 1, ON)).toBe('35+');
		expect(ageGroup(1976, 6, ON)).toBe('50+');
		expect(ageGroup(1961, 6, ON)).toBe('65+');
		expect(ageGroup(1930, 6, ON)).toBe('65+');
	});
});
