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

/** The matches recorded in OPEN with a similar chance, as sent. Both rates are null in a small group. */
export type LiveGroup = {
	chanceFrom: number;
	chanceTo: number;
	/** The mean chance the engine gave the counted team. */
	predictedChance: number | null;
	/** How often that team won. In the upset rate, the share of upsets. Null is not zero. */
	winRate: number | null;
	matches: RoundedCount;
};

/** A group with enough matches for its rates. */
export type RatedGroup = LiveGroup & { predictedChance: number; winRate: number };

/** One chart of how predictions turned out in OPEN's own matches, as of its last release. */
export type LiveChart = {
	/** OPEN has too few predicted matches for the chart yet, so it has no groups. */
	sparse: boolean;
	/** The UTC date of the release, `YYYY-MM-DD`. It can be weeks old. */
	releasedOn: string;
	demonstration: boolean;
	/** Null on a sparse chart. */
	engineVersion: string | null;
	/** Only on a sparse chart. */
	progress: { soFar: RoundedCount; minimum: number } | null;
	/** How many matches the chart covers. Null on a sparse chart. */
	matches: RoundedCount | null;
	/** What the chart counts and how, in sentences to print as they are. */
	method: readonly string[];
	/** Lowest chance first. */
	groups: readonly LiveGroup[];
};

/** Both charts. One is null when it has no release now, which doesn't mean too few matches. */
export type LivePredictions = { live: LiveChart | null; upsets: LiveChart | null };

export type CommunityInsightsOut = OpenComponents['schemas']['CommunityInsightsOut'];
/** The charts of matches. The charts of ratings count players and have their own sections. */
export type MatchChartName = Exclude<
	CommunityInsightsOut['charts'][number]['chart'],
	'rating_spread' | 'ratings_by_age' | 'ratings_by_division'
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

/** One group of players, such as an age group, and how they are rated, as the API rounds it. */
export type RatingGroup = {
	/** An age group's name is as sent, and a division has the name a player reads. */
	name: string;
	/** How many players, as a range: "20 to 49". */
	size: string;
	median: number;
	/** The ends of the middle half of the group's players. */
	low: number;
	high: number;
};

/** The ratings of one format by age or by gender, as of the chart's last release. */
export type RatingGroups = {
	by: 'age' | 'gender';
	format: 'singles' | 'doubles';
	/** The API holds the chart back and doesn't say why, so it has no groups. */
	sparse: boolean;
	/** The UTC date of the release, `YYYY-MM-DD`. */
	releasedOn: string;
	demonstration: boolean;
	/** A sentence of the API's to show with the chart. */
	note: string | null;
	groups: readonly RatingGroup[];
};

/** The player's own ratings, or null when there are none to show. */
export type OwnRatings = Awaited<ReturnType<typeof fetchRatings>>;
