import { http as anyHttp } from 'msw';
import type { components } from '../../api/generated/open';
import { normalizeCode } from '../../domain/codes';
import { openHttp as http } from '../http';
import { ninjaError, notFound, unauthorized, validationError } from '../responses';
import type { MockStore } from '../store';

type PredictionPlayerOut = components['schemas']['PredictionPlayerOut'];

/**
 * The made-up chance an answered question gets, unless `MockState.predictionsByPartner` has one for
 * the partner. The mock never works one out.
 */
export const MOCK_WIN_PERCENT = 62;

const TEAM_SIZE_MESSAGE =
	'Singles needs one player on each side, and doubles needs two on each side.';
const REPEATED_PLAYER_MESSAGE = 'Each player can appear only once in the match.';
const NOT_ON_TEAM_MESSAGE = 'Your own player must be on team.';
const NOTE =
	'An estimate from demonstration ratings, not a promise. Live ratings are provisional between replays, so the estimate can change.';
const SINGLES_NOTE =
	'The odds have not been checked on singles matches yet: the parameters were fitted on doubles matches.';

type RatingOut = NonNullable<PredictionPlayerOut['rating']>;

/** Who plays, as `_OwnMatchQuery` reads it: what a prediction and a score simulation share. */
export type OwnMatch = {
	format: 'singles' | 'doubles';
	team: string[];
	opponents: string[];
};

export const refusedQuery = (field: string, code: string, message: string): Response =>
	validationError([{ field: `query.${field}`, code, message }]);

/** The teams and the format, or the refusal: a malformed code is a 404, before anything else. */
export function readOwnMatch(query: URLSearchParams): OwnMatch | Response {
	const read = (name: 'team' | 'opponents') =>
		query.getAll(name).map((raw) => normalizeCode(raw, 'player'));
	const parsed = [read('team'), read('opponents')];
	if (parsed.flat().some((code) => !code.ok)) return notFound();
	const [team, opponents] = parsed.map((side) =>
		side.flatMap((code) => (code.ok ? [code.value] : []))
	);
	const format = query.get('format');
	if (format !== 'singles' && format !== 'doubles') {
		return refusedQuery('format', 'invalid_choice', 'Not a valid choice.');
	}
	return { format, team, opponents };
}

/** `check_teams`: teams that are wrong in themselves, before any other player is read. */
export function teamRefusal(
	store: MockStore,
	email: string,
	{ format, team, opponents }: OwnMatch
): Response | null {
	const size = format === 'singles' ? 1 : 2;
	if (team.length !== size) return refusedQuery('team', 'team_size', TEAM_SIZE_MESSAGE);
	if (opponents.length !== size) return refusedQuery('opponents', 'team_size', TEAM_SIZE_MESSAGE);
	const codes = [...team, ...opponents];
	const repeated = codes.filter((code, index) => codes.indexOf(code) !== index);
	if (repeated.length > 0) {
		const field = repeated.some((code) => team.includes(code)) ? 'team' : 'opponents';
		return refusedQuery(field, 'duplicate_player', REPEATED_PLAYER_MESSAGE);
	}
	const own = store.playerOfAccount(email);
	if (!own || !team.includes(own.code)) return refusedQuery('team', 'invalid', NOT_ON_TEAM_MESSAGE);
	return null;
}

/** Each player's rating in the format, your team first, or the 404 for one who can't be shown. */
export function shownRatings(
	store: MockStore,
	email: string,
	{ format, team, opponents }: OwnMatch
): { code: string; rating: RatingOut | null }[] | Response {
	const ratings: { code: string; rating: RatingOut | null }[] = [];
	for (const code of [...team, ...opponents]) {
		const found = store.ratingsFor(code, email);
		if (!found) return notFound();
		ratings.push({ code, rating: found.ratings[format] ?? null });
	}
	return ratings;
}

/**
 * `MATCH_PREDICTIONS_ENABLED` off (`MockState.predictionsOff`): every request is a 404, before
 * sign-in. So it comes before the OPEN handlers in `createHandlers`, whose gates answer 403.
 */
export function createMatchPredictionsOffHandlers(store: MockStore) {
	return [
		anyHttp.get('*/api/v1/me/match-prediction', () =>
			store.state.predictionsOff ? notFound() : undefined
		)
	];
}

/**
 * `GET me/match-prediction` (`get_match_prediction`, backend ADR 0146), in the backend's order: a
 * malformed code is a 404, then a question wrong in itself a 422 before any other player is read,
 * then an unknown or inactive player the same 404. A player with no rating in the format gives no
 * percent. Placed after the OPEN handlers, so the gates there run first. The app sends no game
 * format, so the mock reads none and answers with the defaults.
 */
export function createMatchPredictionHandlers(store: MockStore) {
	return [
		http.get('/api/v1/me/match-prediction', ({ request, response }) => {
			const account = store.currentAccount();
			if (!account) return response.untyped(unauthorized());
			const asked = readOwnMatch(new URL(request.url).searchParams);
			if (asked instanceof Response) return response.untyped(asked);
			const wrong = teamRefusal(store, account.email, asked);
			if (wrong) return response.untyped(wrong);
			const ratings = shownRatings(store, account.email, asked);
			if (ratings instanceof Response) return response.untyped(ratings);

			const { format, team } = asked;
			const players: PredictionPlayerOut[] = ratings.map(({ code, rating }, index) => ({
				code,
				side: index < team.length ? 'team' : 'opponents',
				rating
			}));
			const unrated = players.filter((player) => !player.rating).map((player) => player.code);
			const percent = store.state.predictionsByPartner?.[team[1] ?? ''] ?? MOCK_WIN_PERCENT;
			if (percent === 'fail')
				return response.untyped(ninjaError(500, 'server_error', 'Something went wrong.'));
			return response(200).json({
				format,
				scoring_type: 'side_out',
				game_target: 11,
				win_by: 2,
				best_of: 1,
				win_percent: unrated.length > 0 ? null : percent,
				players,
				unrated,
				provisional: players.some((player) => player.rating?.provisional),
				demonstration: true,
				note: format === 'singles' ? `${NOTE} ${SINGLES_NOTE}` : NOTE
			});
		})
	];
}
