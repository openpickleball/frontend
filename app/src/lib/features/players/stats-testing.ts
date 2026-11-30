/**
 * Helpers for the stats tests: made-up stats and a loader that answers with them.
 */
import { AppError, type AppErrorKind } from '#lib/api/index.js';
import { buildCode } from '#lib/domain/index.js';
import { PlayerStatsView } from './stats.svelte.js';
import type { FormatStats, PlayerStats } from './types.js';

export const STATS_CODE = buildCode('player', '4RWN8TQ');

/** Made-up stats in one format. Defaults to doubles with a tie: 3 wins and 1 loss in 5. */
export function formatStats(more: Partial<FormatStats> = {}): FormatStats {
	return {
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
		demonstration: true,
		...more
	};
}

/** Doubles, then singles with no partner or opponent mean, as the backend sends singles. */
export const STATS: PlayerStats = {
	demonstration: true,
	formats: [
		formatStats(),
		formatStats({
			format: 'singles',
			matchesPlayed: 2,
			wins: 1,
			losses: 1,
			averagePartnerRating: null,
			averagePartnerReliability: null,
			averageOpponentRating: null,
			averageOpponentReliability: null
		})
	]
};

export function statsFailure(kind: AppErrorKind = 'server'): AppError {
	return new AppError({ kind, status: 500, code: kind, message: 'Failed.', fields: {} });
}

/**
 * A loader that has loaded `answer`: stats, `null` for a 404, or an error to throw. Pass
 * `'loading'` for one that never answers.
 */
export async function loadedStats(
	answer: PlayerStats | null | Error | 'loading'
): Promise<PlayerStatsView> {
	const view = new PlayerStatsView(async () => {
		if (answer === 'loading') return new Promise<never>(() => {});
		if (answer instanceof Error) throw answer;
		return answer;
	});
	const loading = view.load(STATS_CODE);
	if (answer !== 'loading') await loading;
	return view;
}
