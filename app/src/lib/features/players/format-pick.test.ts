import { describe, expect, it } from 'vitest';
import { FormatPick, parseFormat } from './format-pick.svelte.js';
import { divisionFormat } from './services.js';

describe('FormatPick (frontend#408)', () => {
	it('opens on Doubles', () => {
		const pick = new FormatPick();
		expect(pick.group).toBe('doubles');
		expect(pick.format).toBe('doubles');
		expect(pick.query).toBe('');
	});

	it('shows Singles when the picker picks it', () => {
		const pick = new FormatPick();
		pick.group = 'singles';
		expect(pick.format).toBe('singles');
		expect(pick.query).toBe('?format=singles');
		pick.group = 'doubles';
		expect(pick.format).toBe('doubles');
	});

	it('opens on a format from the address, and keeps it in the query', () => {
		expect(new FormatPick({ format: 'singles' }).query).toBe('?format=singles');
	});

	it('ignores a format it does not know', () => {
		expect(new FormatPick({ format: 'quads' }).format).toBe('doubles');
		expect(new FormatPick({ format: '' }).format).toBe('doubles');
	});

	it('picks only Singles or Doubles', () => {
		const pick = new FormatPick({ format: 'mixed_doubles' });
		expect(pick.format).toBe('doubles');
		pick.pick('doubles_men');
		expect(pick.format).toBe('doubles');
		pick.pick('singles');
		expect(pick.format).toBe('singles');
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
	it("reads the player's gender as the format it rates", () => {
		expect(divisionFormat('womens')).toBe('doubles_women');
		expect(divisionFormat('mens')).toBe('doubles_men');
		expect(divisionFormat('')).toBeNull();
	});
});
