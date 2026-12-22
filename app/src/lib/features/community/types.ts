import type { OpenComponents } from '#lib/api/index.js';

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
