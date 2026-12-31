import { mockStore, type MockStore } from '../store';
import { createAgreementHandlers } from './agreements';
import { createAllauthHandlers } from './allauth';
import { createClubMemberHandlers } from './club-members';
import { createClubPictureHandlers } from './club-pictures';
import { createClubHandlers } from './clubs';
import { createCommunityHandlers } from './community';
import { createDataExportHandlers } from './data-export';
import { createEventHandlers } from './events';
import { createGroupStandingHandlers } from './group-standing';
import { createHighestRatingHandlers } from './highest-rating';
import { createHighlightsHandlers } from './highlights';
import { createInsightsSummaryHandlers } from './insights-summary';
import { createInsightsHandlers } from './insights';
import { createLinkRequestHandlers } from './link-requests';
import { createMatchMapHandlers } from './match-map';
import {
	createMatchPredictionHandlers,
	createMatchPredictionsOffHandlers
} from './match-prediction';
import { createMilestonesHandlers } from './milestones';
import { createNotificationHandlers } from './notifications';
import { createOpenHandlers } from './open';
import { createOpponentsHandlers } from './opponents';
import { createOrganizerHandlers } from './organizers';
import { createPasskeyHandlers } from './passkeys';
import { createVoidDisputeHandlers } from './void-disputes';
import { createPerformanceHandlers } from './performance';
import { createPictureHandlers } from './pictures';
import { createPlayerStatsHandlers } from './player-stats';
import { createPredictionHandlers } from './predictions';
import { createProviderHandlers } from './providers';
import {
	createRatingSimulationHandlers,
	createRatingSimulationsOffHandlers
} from './rating-simulation';
import { createSearchHandlers } from './search';
import { createSeasonRecapHandlers } from './season-recap';
import { createPhotonHandlers } from './photon';

/**
 * Every endpoint the app uses: allauth and the OPEN API (with `me/player`, player profiles and
 * ratings). Search comes before the OPEN handlers, because `/api/v1/players/{code}` would also
 * match `/api/v1/players/search`. The Event, organizer, club, partner and head-to-head records and
 * your own insights come after them, so the `mfa_required` gate in `open.ts` runs first. Match
 * predictions and score simulations that are off come before them, because the backend answers that
 * 404 first.
 */
export function createHandlers(store: MockStore = mockStore) {
	return [
		...createAllauthHandlers(store),
		...createPasskeyHandlers(store),
		...createProviderHandlers(store),
		...createSearchHandlers(store),
		...createMatchPredictionsOffHandlers(store),
		...createRatingSimulationsOffHandlers(store),
		...createOpenHandlers(store),
		...createLinkRequestHandlers(store),
		...createMatchPredictionHandlers(store),
		...createRatingSimulationHandlers(store),
		...createAgreementHandlers(store),
		...createVoidDisputeHandlers(store),
		...createDataExportHandlers(store),
		...createNotificationHandlers(store),
		...createEventHandlers(store),
		...createOrganizerHandlers(store),
		...createClubHandlers(store),
		...createClubMemberHandlers(store),
		...createClubPictureHandlers(store),
		...createPictureHandlers(store),
		...createPredictionHandlers(store),
		...createCommunityHandlers(store),
		...createPlayerStatsHandlers(store),
		...createGroupStandingHandlers(store),
		...createHighestRatingHandlers(store),
		...createPerformanceHandlers(store),
		...createHighlightsHandlers(store),
		...createMatchMapHandlers(store),
		...createInsightsSummaryHandlers(store),
		...createInsightsHandlers(store),
		...createMilestonesHandlers(store),
		...createOpponentsHandlers(store),
		...createSeasonRecapHandlers(store),
		...createPhotonHandlers()
	];
}

/**
 * For `PUBLIC_API_MOCK=missing`: only the place search, so a mock run never reaches the real
 * Photon. The backend now has every OPEN endpoint the app calls, ratings included, so they all
 * go to it.
 */
export function createMissingHandlers() {
	return [...createPhotonHandlers()];
}

export const handlers = createHandlers();
export const missingHandlers = createMissingHandlers();
