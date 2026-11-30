import { describe, expect, it } from 'vitest';
import type { OpenComponents } from '#lib/api/index.js';
import {
	formatAverage,
	formatPercentage,
	toPlayerStats,
	type FormatStatsOut,
	type PlayerStatsOut
} from './stats.js';

function entry(more: Partial<FormatStatsOut> = {}): FormatStatsOut {
	return {
		matches_played: 5,
		wins: 3,
		losses: 1,
		games_played: 11,
		points_won: 104,
		points_lost: 91,
		average_points_won_per_game: 9.454545,
		average_points_lost_per_game: 8.272727,
		points_won_percentage: 53.333333,
		average_partner_rating: 3.512,
		average_partner_reliability: 61.7,
		average_opponent_rating: 3.408,
		average_opponent_reliability: 70.2,
		demonstration: true,
		...more
	};
}

function out(stats: PlayerStatsOut['stats']): PlayerStatsOut {
	return { code: 'P-4RWN-8TQ', demonstration: true, stats };
}

describe('toPlayerStats', () => {
	it('keeps every figure as sent, a tied match included (wins plus losses below played)', () => {
		const found = toPlayerStats(out({ doubles: entry() }));
		expect(found).toEqual({
			demonstration: true,
			formats: [
				{
					format: 'doubles',
					matchesPlayed: 5,
					wins: 3,
					losses: 1,
					gamesPlayed: 11,
					pointsWon: 104,
					pointsLost: 91,
					averagePointsWonPerGame: 9.454545,
					averagePointsLostPerGame: 8.272727,
					pointsWonPercentage: 53.333333,
					averagePartnerRating: 3.512,
					averagePartnerReliability: 61.7,
					averageOpponentRating: 3.408,
					averageOpponentReliability: 70.2,
					demonstration: true
				}
			]
		});
	});

	it('lists Singles and Doubles first, then the breakdown, whatever order they came in', () => {
		const found = toPlayerStats(
			out({ singles: entry(), mixed_doubles: entry(), doubles: entry() })
		);
		expect(found.formats.map((f) => f.format)).toEqual(['singles', 'doubles', 'mixed_doubles']);
	});

	it('leaves out a format the app does not know', () => {
		const stats = { doubles: entry(), pickleball_triples: entry() } as unknown as Record<
			OpenComponents['schemas']['RatingFormat'],
			FormatStatsOut
		>;
		expect(toPlayerStats(out(stats)).formats.map((f) => f.format)).toEqual(['doubles']);
	});

	it('keeps null averages null, never 0', () => {
		const found = toPlayerStats(
			out({
				singles: entry({
					average_points_won_per_game: null,
					average_points_lost_per_game: null,
					points_won_percentage: null,
					average_partner_rating: null,
					average_partner_reliability: null,
					average_opponent_rating: null,
					average_opponent_reliability: null
				})
			})
		);
		const [singles] = found.formats;
		expect(singles.averagePointsWonPerGame).toBeNull();
		expect(singles.averagePointsLostPerGame).toBeNull();
		expect(singles.pointsWonPercentage).toBeNull();
		expect(singles.averagePartnerRating).toBeNull();
		expect(singles.averagePartnerReliability).toBeNull();
		expect(singles.averageOpponentRating).toBeNull();
		expect(singles.averageOpponentReliability).toBeNull();
	});

	it('is an empty list when no match has counted yet', () => {
		expect(toPlayerStats(out({}))).toEqual({ demonstration: true, formats: [] });
	});
});

describe('number formats', () => {
	it('shows a percentage to one decimal', () => {
		expect(formatPercentage(53.333333)).toBe('53.3%');
		expect(formatPercentage(100)).toBe('100.0%');
	});

	it('shows points per game to one decimal', () => {
		expect(formatAverage(9.454545)).toBe('9.5');
		expect(formatAverage(0)).toBe('0.0');
	});
});
