/**
 * The labels the backend sends with every rating (backend 46164794), worked out from the fields
 * the fixtures already hold, so a fixture can never disagree with the rule.
 *
 * - `official`: true for the two official OPEN ratings, singles and doubles (backend ADR 0103).
 *   Mixed, men's and women's doubles are category stats.
 * - `reliability_level`: `apps/ratings/reliability.py` (ADR 0110): new below 30, building from 30,
 *   reliable from 60 but only once the rating is established. The stored value is compared as it
 *   is, never rounded.
 *
 * This is mock data only. The app never works these out: it reads what the backend sends.
 */
import type { components } from '../api/generated/open';

type RatingFormat = components['schemas']['RatingFormat'];
type ReliabilityLevel = components['schemas']['ReliabilityLevel'];

/** Below it, a rating is new. The rating explanation asks the same (`rating-explanation.ts`). */
export const BUILDING_FROM = 30;
const RELIABLE_FROM = 60;

export function reliabilityLevel(reliability: number, established: boolean): ReliabilityLevel {
	if (reliability >= RELIABLE_FROM && established) return 'reliable';
	if (reliability >= BUILDING_FROM) return 'building';
	return 'new';
}

export function isOfficial(format: RatingFormat): boolean {
	return format === 'singles' || format === 'doubles';
}

/** `official` and `reliability_level` for one rating in `format`. */
export function ratingLabels(
	format: RatingFormat,
	rating: { reliability: number; established: boolean }
): { official: boolean; reliability_level: ReliabilityLevel } {
	return {
		official: isOfficial(format),
		reliability_level: reliabilityLevel(rating.reliability, rating.established)
	};
}
