import type { OpenComponents } from '#lib/api/index.js';
import { FORMAT_LABELS } from './ratings.js';
import type { FormatStats, PlayerStats, RatingFormat } from './types.js';

export type PlayerStatsOut = OpenComponents['schemas']['PlayerStatsOut'];
export type FormatStatsOut = OpenComponents['schemas']['FormatStatsOut'];

const ORDER = Object.keys(FORMAT_LABELS) as RatingFormat[];

function toFormatStats(format: RatingFormat, dto: FormatStatsOut): FormatStats {
	return {
		format,
		matchesPlayed: dto.matches_played,
		wins: dto.wins,
		losses: dto.losses,
		gamesPlayed: dto.games_played,
		pointsWon: dto.points_won,
		pointsLost: dto.points_lost,
		averagePointsWonPerGame: dto.average_points_won_per_game,
		averagePointsLostPerGame: dto.average_points_lost_per_game,
		pointsWonPercentage: dto.points_won_percentage,
		averagePartnerRating: dto.average_partner_rating,
		averagePartnerReliability: dto.average_partner_reliability,
		averageOpponentRating: dto.average_opponent_rating,
		averageOpponentReliability: dto.average_opponent_reliability,
		demonstration: dto.demonstration
	};
}

/**
 * The stats the backend sent, in the profile's format order. A format the app doesn't know is
 * left out. Every figure stays as sent: nothing is added up, averaged or rounded here.
 */
export function toPlayerStats(dto: PlayerStatsOut): PlayerStats {
	const formats: FormatStats[] = [];
	for (const format of ORDER) {
		const entry = dto.stats[format];
		if (entry) formats.push(toFormatStats(format, entry));
	}
	return { formats, demonstration: dto.demonstration };
}

/** A share of points, 0 to 100, to one decimal: "53.3%". Display only. */
export function formatPercentage(value: number): string {
	return `${value.toFixed(1)}%`;
}

/** Points per game, to one decimal: "9.5". Display only. */
export function formatAverage(value: number): string {
	return value.toFixed(1);
}
