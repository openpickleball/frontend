import type { OpenComponents } from '#lib/api/index.js';
import type { fetchRatings } from '#lib/features/players/index.js';

export type PredictionResultsOut = OpenComponents['schemas']['PredictionResultsOut'];

/** The matches the engine gave a similar chance. Chances and rates are fractions from 0 to 1. */
export type PredictionGroup = {
	/** The edges of the group's predicted chances. */
	chanceFrom: number;
	chanceTo: number;
	/** The mean chance the engine gave one team in each match. */
	predictedChance: number;
	/** How often that team won, and the 95% range for it. */
	winRate: number;
	winRateLow: number;
	winRateHigh: number;
	matchesCount: number;
	/** The backend's word that the group has too few matches to say much. */
	small: boolean;
};

/** How the engine's predictions turned out in the published evaluation, as sent. */
export type PredictionResults = {
	demonstration: boolean;
	matchesCount: number;
	clubsCount: number;
	format: PredictionResultsOut['format'];
	/** What the results do not show, in sentences to print as they are. */
	limits: readonly string[];
	reportUrl: string;
	methodUrl: string;
	/** A group with fewer matches than this is small. */
	smallGroupMatches: number;
	/** Lowest predicted chance first. */
	groups: readonly PredictionGroup[];
};

export type CommunityInsightsOut = OpenComponents['schemas']['CommunityInsightsOut'];
/** The charts of matches. `rating_spread` counts players and has its own section. */
export type MatchChartName = Exclude<
	CommunityInsightsOut['charts'][number]['chart'],
	'rating_spread'
>;

/**
 * A number of matches or players as the API rounds it. Exactly one of the two is set: 30 or more,
 * or fewer than 10, which can be none.
 */
export type RoundedCount = { atLeast: number | null; fewerThan: number | null };

/** One bar of a match chart, such as a month. The name is the API's: `2026-12`, `monday`. */
export type MatchGroup = RoundedCount & { name: string };

/** One chart of how many matches are played in OPEN, as of its last release. */
export type MatchChart = {
	name: MatchChartName;
	/** OPEN has too few matches for the chart yet, so it has no groups. */
	sparse: boolean;
	/** The UTC date of the release, `YYYY-MM-DD`. */
	releasedOn: string;
	demonstration: boolean;
	/** Only on a sparse chart, and null there once it has enough. */
	progress: { soFar: RoundedCount; minimum: number } | null;
	groups: readonly MatchGroup[];
};

/** One band of ratings, and how many players are in it. Its ends and name are as sent. */
export type RatingBand = RoundedCount & { name: string; from: number; to: number };

/** How the ratings of one format are spread, as of its last release. */
export type RatingSpread = {
	format: 'singles' | 'doubles';
	/** Too few players, or players in too few bands, so it has no bands. */
	sparse: boolean;
	/** The UTC date of the release, `YYYY-MM-DD`. */
	releasedOn: string;
	demonstration: boolean;
	/** Only on a sparse spread, and null there once it has enough players. */
	progress: { soFar: RoundedCount; minimum: number } | null;
	/** Lowest ratings first. They differ in width, because a small one joins its neighbor. */
	bands: readonly RatingBand[];
};

/** The player's own ratings, or null when there are none to show. */
export type OwnRatings = Awaited<ReturnType<typeof fetchRatings>>;
