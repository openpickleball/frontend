import { http as anyHttp } from 'msw';
import type { components } from '../../api/generated/open';
import { MAX_GAMES } from '../../domain/models';
import { todayLocal, validateMatch } from '../../domain/scores';
import { openHttp as http } from '../http';
import { ninjaError, notFound, throttled, unauthorized, validationError } from '../responses';
import type { MockStore } from '../store';
import { readOwnMatch, refusedQuery, shownRatings, teamRefusal } from './match-prediction';

type RatingSimulationOut = components['schemas']['RatingSimulationOut'];
type MatchType = RatingSimulationOut['match_type'];

/** The made-up changes for a win and for a loss. The mock never works one out. */
export const MOCK_WIN_CHANGE = 0.0213;
export const MOCK_LOSS_CHANGE = -0.0187;
/** The wait a made-up 429 names, in seconds. */
const MOCK_WAIT = '20';

const MATCH_TYPES: readonly MatchType[] = ['tournament', 'league', 'rec_verified', 'self_reported'];

// The texts of the backend's `apps/ratings/schemas.py` (`SIMULATION_*`), word for word.
const NOTE =
	'An estimate from demonstration ratings, not a promise. The real change can differ: any match rated first changes the starting point, and a later recalculation can too.';
const SELF_REPORTED_NOTE = 'It assumes that both teams confirm the match.';
const SINGLES_NOTE =
	'The change has not been checked on singles matches yet: the parameters were fitted on doubles matches.';
export const LOWERING_WIN =
	'Your rating follows the share of points you win. You were expected to win a larger share, so this win would lower it.';
export const REPEAT_LIMIT =
	'This match would not count, so it would not change your rating. The same two teams have already reported as many matches themselves as OPEN counts in 90 days.';
export const NOT_COUNTED = 'This match would not count, so it would not change your rating.';
const UNAVAILABLE = "A score can't be tried right now. Try again in a moment.";

/**
 * `RATING_SIMULATIONS_ENABLED` off (`MockState.simulationsOff`): every request is a 404, before
 * sign-in. So it comes before the OPEN handlers in `createHandlers`, whose gates answer 403.
 */
export function createRatingSimulationsOffHandlers(store: MockStore) {
	return [
		anyHttp.get('*/api/v1/me/rating-simulation', () =>
			store.state.simulationsOff ? notFound() : undefined
		)
	];
}

/**
 * `GET me/rating-simulation` (`get_rating_simulation`, backend ADR 0160), in the backend's order:
 * the limit, a malformed code, the teams, the score, the players, then the ratings. The change is a
 * fixed one, or the one in `MockState.simulation`. Placed after the OPEN handlers, so the gates
 * there run first.
 */
export function createRatingSimulationHandlers(store: MockStore) {
	return [
		http.get('/api/v1/me/rating-simulation', ({ request, response }) => {
			const account = store.currentAccount();
			if (!account) return response.untyped(unauthorized());
			const made = store.state.simulation;
			const failure = made && 'status' in made ? made.status : null;
			if (failure === 429) {
				const refusal = throttled();
				refusal.headers.set('Retry-After', MOCK_WAIT);
				return response.untyped(refusal);
			}

			const query = new URL(request.url).searchParams;
			const asked = readOwnMatch(query);
			if (asked instanceof Response) return response.untyped(asked);
			const matchType = MATCH_TYPES.find((type) => type === query.get('match_type'));
			if (!matchType) {
				return response.untyped(
					refusedQuery('match_type', 'invalid_choice', 'Not a valid choice.')
				);
			}
			const sent = query.getAll('games');
			if (sent.length > MAX_GAMES) {
				const message = `Enter at most ${MAX_GAMES} games.`;
				return response.untyped(refusedQuery('games', 'too_many_games', message));
			}
			const wrong = teamRefusal(store, account.email, asked);
			if (wrong) return response.untyped(wrong);

			const number = (name: string, usual: number) => Number(query.get(name) ?? usual);
			const checked = validateMatch({
				format: asked.format,
				playedOn: todayLocal(),
				teamA: asked.team,
				teamB: asked.opponents,
				games: sent.map((game) => {
					const points = /^([0-9]{1,3})-([0-9]{1,3})$/.exec(game);
					return points ? { teamA: Number(points[1]), teamB: Number(points[2]) } : {};
				}),
				bestOf: number('best_of', 1),
				gameTarget: number('game_target', 11),
				scoringType: query.get('scoring_type') ?? 'side_out',
				winBy: number('win_by', 2)
			});
			if (!checked.ok) {
				const issues = checked.error.map((issue) => ({ ...issue, field: `query.${issue.field}` }));
				return response.untyped(validationError(issues));
			}
			const { games, bestOf, gameTarget, winBy } = checked.value;

			const ratings = shownRatings(store, account.email, asked);
			if (ratings instanceof Response) return response.untyped(ratings);
			const unrated = ratings.filter(({ rating }) => !rating).map(({ code }) => code);
			// The backend works out nothing for a player with no rating, so nothing there can fail.
			if (failure === 503 && unrated.length === 0) {
				return response.untyped(ninjaError(503, 'unavailable', UNAVAILABLE));
			}
			if (failure === 500 && unrated.length === 0) {
				return response.untyped(ninjaError(500, 'server_error', 'Something went wrong.'));
			}

			const won = games.filter((game) => game.teamA > game.teamB).length > games.length / 2;
			let outcome: RatingSimulationOut['outcome'] = 'unrated';
			let change: number | null = null;
			let explanation: string | null = null;
			if (unrated.length === 0) {
				outcome = made && 'outcome' in made ? made.outcome : 'estimated';
				if (outcome === 'repeat_limit') explanation = REPEAT_LIMIT;
				else if (outcome === 'not_counted') explanation = NOT_COUNTED;
				else {
					change =
						made && 'change' in made ? made.change : won ? MOCK_WIN_CHANGE : MOCK_LOSS_CHANGE;
					if (won && change < 0) explanation = LOWERING_WIN;
				}
			}
			return response(200).json({
				format: asked.format,
				match_type: matchType,
				scoring_type: 'side_out',
				game_target: gameTarget,
				win_by: winBy,
				best_of: bestOf,
				games: games.map((game) => ({ team: game.teamA, opponents: game.teamB })),
				outcome,
				change,
				explanation,
				unrated,
				provisional: ratings.some(({ rating }) => rating?.provisional),
				demonstration: true,
				note: [
					NOTE,
					...(matchType === 'self_reported' ? [SELF_REPORTED_NOTE] : []),
					...(asked.format === 'singles' ? [SINGLES_NOTE] : [])
				].join(' ')
			});
		})
	];
}
