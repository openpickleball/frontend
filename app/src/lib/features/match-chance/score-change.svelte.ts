import { EstimateCheck, type ChanceDeps } from './match-chance.svelte.js';
import {
	fetchScoreChange,
	scoreAvailable,
	type ScoreChange,
	type ScoreQuestion
} from './score-change.js';

export type ScoreDeps = ChanceDeps<ScoreQuestion, ScoreChange>;

/** The check of Try a score. An answer goes once anything it was asked for changes. */
export class ScoreCheck extends EstimateCheck<ScoreQuestion, ScoreChange> {
	constructor(
		own: string,
		deps: ScoreDeps = {
			fetch: (question) => fetchScoreChange(question),
			available: scoreAvailable
		}
	) {
		super(own, deps);
	}
}
