import { EstimateCheck, type ChanceDeps } from './match-chance.svelte.js';
import type { ScoreChange, ScoreQuestion } from './score-change.js';

export type ScoreDeps = ChanceDeps<ScoreQuestion, ScoreChange>;

/**
 * The check of Try a score. An answer goes once anything it was asked for changes. The backend
 * answers for whoever the cookie signs in, which another tab can change, so give it `sameAccount`.
 */
export class ScoreCheck extends EstimateCheck<ScoreQuestion, ScoreChange> {}
