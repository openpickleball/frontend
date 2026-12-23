/** Helpers for the player card's tests: made-up ratings, stats and a drawn shape as a picture. */
import type { PlayerCardInput, PlayerCardStats } from './player-card.js';
import { formatStats } from './stats-testing.js';
import type { Rating } from './types.js';

export const cardRating = (more: Partial<Rating> = {}): Rating => ({
	format: 'doubles',
	value: 3.62,
	reliability: 80,
	reliabilityLevel: 'reliable',
	established: true,
	demonstration: true,
	updatedAt: '2026-11-15T09:00:00Z',
	matchesPlayed: 48,
	lastPlayed: '2026-11-02',
	percentile: null,
	...more
});

export const DOUBLES = cardRating();
export const SINGLES = cardRating({
	format: 'singles',
	value: 3.41,
	reliabilityLevel: 'building'
});

export const DOUBLES_STATS = formatStats({
	matchesPlayed: 48,
	wins: 29,
	losses: 19,
	pointsWonPercentage: 53.333
});
export const SINGLES_STATS = formatStats({
	format: 'singles',
	matchesPlayed: 12,
	wins: 7,
	losses: 5,
	pointsWonPercentage: 51.2
});

/** Stats for both formats, with a best run for each. */
export const cardStats = (more: Partial<PlayerCardStats> = {}): PlayerCardStats => ({
	demonstration: true,
	formats: [DOUBLES_STATS, SINGLES_STATS],
	bestRuns: { doubles: 6, singles: 3 },
	...more
});

/** Everything on the card but the picture. The player is made up. */
export const cardInput = (more: Partial<PlayerCardInput> = {}): PlayerCardInput => ({
	ratings: [DOUBLES, SINGLES],
	stats: cardStats(),
	name: 'Riley Marsh',
	place: 'Austin, TX',
	picture: null,
	...more
});

/** One flat color, wider than it is high, so a test can find it in the picture. */
export function shape(color: string): HTMLCanvasElement {
	const canvas = document.createElement('canvas');
	canvas.width = 300;
	canvas.height = 200;
	const ctx = canvas.getContext('2d')!;
	ctx.fillStyle = color;
	ctx.fillRect(0, 0, 300, 200);
	return canvas;
}
