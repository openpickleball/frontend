import { describe, expect, it } from 'vitest';
import { COMMUNITY_START, GROUP_WITHHELD, progressText } from './unlock.js';

describe('progressText', () => {
	it('says the community is just getting started when the API sends no number', () => {
		expect(progressText(null)).toBe("We're just getting started.");
		expect(progressText(null)).toBe(COMMUNITY_START);
	});

	it('prints the number exactly as sent, never rounded or added to', () => {
		expect(progressText(30)).toBe('30 or more so far.');
		expect(progressText(31)).toBe('31 or more so far.');
		expect(progressText(1234)).toBe('1234 or more so far.');
		expect(progressText(0)).toBe('0 or more so far.');
	});
});

describe('GROUP_WITHHELD', () => {
	it('says why a group figure is withheld', () => {
		expect(GROUP_WITHHELD).toBe('Not enough players yet to show this without pointing at someone.');
	});
});
