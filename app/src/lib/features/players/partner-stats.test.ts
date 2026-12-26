import { describe, expect, it } from 'vitest';
import {
	toHeadToHead,
	toPartnerStats,
	type HeadToHeadOut,
	type PlayerPartnerStatsOut
} from './partner-stats.js';

// Made-up players and records.

describe('toPartnerStats', () => {
	it('keeps every partner in the order sent, with each record as sent', () => {
		const dto: PlayerPartnerStatsOut = {
			code: 'P-9HJD-3XKB',
			partners: [
				{
					partner: { code: 'P-T6BZ-0NQ7', display_name: 'Kit Ashdown' },
					matches_played: 38,
					wins: 24,
					losses: 14
				},
				{
					partner: { code: null, display_name: 'Inactive player' },
					matches_played: 3,
					wins: 1,
					losses: 1
				}
			]
		};
		expect(toPartnerStats(dto)).toEqual({
			partners: [
				{
					partner: { code: 'P-T6BZ-0NQ7', displayName: 'Kit Ashdown' },
					matchesPlayed: 38,
					wins: 24,
					losses: 14
				},
				// A tie: played is more than wins and losses, and stays as sent.
				{
					partner: { code: null, displayName: 'Inactive player' },
					matchesPlayed: 3,
					wins: 1,
					losses: 1
				}
			]
		});
	});

	const record = {
		partner: { code: 'P-T6BZ-0NQ7', display_name: 'Kit Ashdown' },
		matches_played: 14,
		wins: 9,
		losses: 5
	};
	const onlyPartner = (item: PlayerPartnerStatsOut['partners'][number]) =>
		toPartnerStats({ code: 'P-9HJD-3XKB', partners: [item] }).partners[0];

	it('keeps your results with a partner against what was expected, as sent', () => {
		const versus = {
			matches_compared: 12,
			matches_left_out: 2,
			minimum: 5,
			needed: 0,
			average_difference: 0.0321,
			provisional: true,
			demonstration: true as const
		};
		expect(onlyPartner({ ...record, versus_expected: versus }).versusExpected).toEqual({
			averageDifference: 0.0321,
			matchesCompared: 12,
			needed: 0,
			demonstration: true
		});
	});

	it('tells no results on a hidden partner from an answer without the field', () => {
		expect(onlyPartner({ ...record, versus_expected: null }).versusExpected).toBeNull();
		expect(onlyPartner(record)).not.toHaveProperty('versusExpected');
	});

	it('is an empty list when the player has no counted doubles match', () => {
		expect(toPartnerStats({ code: 'P-9HJD-3XKB', partners: [] })).toEqual({ partners: [] });
	});
});

describe('toHeadToHead', () => {
	it('keeps the opponent and every record as sent', () => {
		const dto: HeadToHeadOut = {
			code: 'P-4RWN-8TQX',
			opponent: { code: 'P-9HJD-3XKB', display_name: 'Oren Quill' },
			overall: { matches_played: 13, wins: 7, losses: 5 },
			singles: { matches_played: 0, wins: 0, losses: 0 },
			doubles: { matches_played: 13, wins: 7, losses: 5 }
		};
		expect(toHeadToHead(dto)).toEqual({
			opponent: { code: 'P-9HJD-3XKB', displayName: 'Oren Quill' },
			overall: { matchesPlayed: 13, wins: 7, losses: 5 },
			singles: { matchesPlayed: 0, wins: 0, losses: 0 },
			doubles: { matchesPlayed: 13, wins: 7, losses: 5 }
		});
	});
});
