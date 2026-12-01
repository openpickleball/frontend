import { describe, expect, it } from 'vitest';
import { FormatPick, parseFormat } from './format-pick.svelte.js';
import { divisionFormat } from './services.js';
import type { DivisionFormat } from './types.js';

describe('FormatPick (frontend#408)', () => {
	it('opens on Doubles > Overall', () => {
		const pick = new FormatPick();
		expect(pick.group).toBe('doubles');
		expect(pick.format).toBe('doubles');
		expect(pick.query).toBe('');
	});

	it('shows Singles when row one picks it, and remembers row two for Doubles', () => {
		const pick = new FormatPick();
		pick.doubles = 'mixed_doubles';
		pick.group = 'singles';
		expect(pick.format).toBe('singles');
		pick.group = 'doubles';
		expect(pick.format).toBe('mixed_doubles');
	});

	it("offers only the player's own division, and falls back to Overall for another", () => {
		let division: DivisionFormat | null = 'doubles_women';
		const pick = new FormatPick({ division: () => division });
		pick.doubles = 'doubles_women';
		expect(pick.format).toBe('doubles_women');
		pick.doubles = 'doubles_men';
		expect(pick.format).toBe('doubles');
		division = null;
		pick.doubles = 'doubles_women';
		expect(pick.format).toBe('doubles');
	});

	it('opens on a format from the address, and keeps it in the query', () => {
		expect(new FormatPick({ format: 'singles' }).query).toBe('?format=singles');
		expect(new FormatPick({ format: 'mixed_doubles' }).format).toBe('mixed_doubles');
		const division = new FormatPick({ format: 'doubles_men', division: () => 'doubles_men' });
		expect(division.format).toBe('doubles_men');
		expect(division.query).toBe('?format=doubles_men');
	});

	it('ignores a format it does not know', () => {
		expect(new FormatPick({ format: 'quads' }).format).toBe('doubles');
		expect(new FormatPick({ format: '' }).format).toBe('doubles');
	});

	it('with the breakdown off, picks only Singles or Doubles', () => {
		const pick = new FormatPick({ breakdown: false, format: 'mixed_doubles' });
		expect(pick.format).toBe('doubles');
		pick.doubles = 'mixed_doubles';
		expect(pick.format).toBe('doubles');
		pick.pick('singles');
		expect(pick.format).toBe('singles');
		expect(pick.breakdown).toBe(false);
	});
});

describe('parseFormat', () => {
	it('knows the five formats and nothing else', () => {
		for (const format of ['singles', 'doubles', 'mixed_doubles', 'doubles_women', 'doubles_men']) {
			expect(parseFormat(format)).toBe(format);
		}
		expect(parseFormat('Singles')).toBeNull();
		expect(parseFormat(null)).toBeNull();
	});
});

describe('divisionFormat', () => {
	it("reads the player's gender division as the format it rates", () => {
		expect(divisionFormat('womens')).toBe('doubles_women');
		expect(divisionFormat('mens')).toBe('doubles_men');
		expect(divisionFormat('')).toBeNull();
	});
});
