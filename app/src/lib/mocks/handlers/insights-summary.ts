import type { components } from '../../api/generated/open';
import { openHttp as http } from '../http';
import { unauthorized, validationError } from '../responses';
import type { FieldIssue, MockMatch, MockStore } from '../store';

type Schemas = components['schemas'];
type MatchFormat = Schemas['MatchFormat'];
type MatchResult = Schemas['MatchResult'];

/** The minimums in the backend's `apps/insights/personal.py`: under one, plain counts only. */
const CLOSE_GAMES_MINIMUM = 5;
const COMEBACKS_MINIMUM = 5;
const DECIDING_GAMES_MINIMUM = 5;
const POINTS_MINIMUM = 5;
const STREAKS_MINIMUM = 3;
const VARIETY_MINIMUM = 3;
/** `CLOSE_GAME_MARGIN`: a close game's winner won it by at most this many points. */
export const CLOSE_GAME_MARGIN = 2;

/** `Shown.of`: a part's state for `count` against its `minimum`. */
export function shown(count: number, minimum: number) {
	const state: Schemas['ShownState'] = count === 0 ? 'empty' : count < minimum ? 'sparse' : 'ready';
	return { state, minimum, needed: Math.max(minimum - count, 0) };
}

/** What was won and lost, with the won fraction only for a ready part that has a total. */
function wonAndLost(won: number, lost: number, count: number, minimum: number) {
	const part = shown(count, minimum);
	const share = part.state === 'ready' && won + lost > 0 ? won / (won + lost) : null;
	return { ...part, won, lost, share };
}

/** One match from `code`'s side: the two teams, and each game as [own points, other points]. */
function side(match: MockMatch, code: string) {
	const onA = match.teamA.includes(code);
	return {
		match,
		own: onA ? match.teamA : match.teamB,
		others: onA ? match.teamB : match.teamA,
		games: match.games.map((g) => (onA ? [g.a, g.b] : [g.b, g.a]))
	};
}
export type Side = ReturnType<typeof side>;

const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);
/** How many games the player's team won by 1 to `margin` points. */
export const wonBy = (games: number[][], margin = Infinity) =>
	games.filter(([own, other]) => own > other && own - other <= margin).length;
export const lostBy = (games: number[][], margin?: number) =>
	wonBy(
		games.map(([own, other]) => [other, own]),
		margin
	);

export function summaryMatch({ match, games }: Side): Schemas['SummaryMatchOut'] {
	const won = wonBy(games);
	const lost = lostBy(games);
	return {
		code: match.code,
		played_on: match.playedOn,
		result: won > lost ? 'win' : won < lost ? 'loss' : 'neither',
		points_won: sum(games.map(([own]) => own)),
		points_lost: sum(games.map(([, other]) => other))
	};
}

/** `_numbered_game_won` for game 1: the player's team lost it, in a best of 3 or 5. */
const lostGameOne = ({ match, games }: Side) => match.bestOf > 1 && lostBy(games.slice(0, 1)) === 1;

/**
 * `_deciding_game`: the result of the last game a best of 3 or 5 can have, when the games before it
 * were level. Null for a match without one.
 */
function decidingGame({ match, games }: Side): MatchResult | null {
	const last = games.slice(match.bestOf - 1, match.bestOf);
	const ahead = wonBy(games) - lostBy(games);
	if (match.bestOf === 1) return null;
	if (wonBy(last) === 1 && ahead === 1) return 'win';
	return lostBy(last) === 1 && ahead === -1 ? 'loss' : null;
}

/** `_streaks`: a match that is neither a win nor a loss ends a run and starts none. */
export function streaks(results: MatchResult[]): Schemas['StreaksOut'] {
	let run = 0;
	let best = 0;
	results.forEach((result, index) => {
		run = result === 'neither' ? 0 : results[index - 1] === result ? run + 1 : 1;
		if (result === 'win') best = Math.max(best, run);
	});
	const newest = results.at(-1);
	return {
		...shown(results.length, STREAKS_MINIMUM),
		current_result: newest === undefined || newest === 'neither' ? null : newest,
		current_length: run,
		best_win: best
	};
}

/** The matches of `code` that count, singles and doubles, from its side and in the order played. */
export function countedMatches(store: MockStore, code: string | undefined): Side[] {
	return (
		store.state.matches
			.filter((match) => match.status === 'confirmed' && !match.hold)
			.filter((match) => code && (match.teamA.includes(code) || match.teamB.includes(code)))
			// The store has no time played, so the order within a day is the order recorded.
			.sort((a, b) => a.playedOn.localeCompare(b.playedOn) || a.seq - b.seq)
			.map((match) => side(match, code!))
	);
}

/** `insights_summary`: the player's own counted matches in one format, in the order played. */
function insightsSummary(
	store: MockStore,
	code: string | undefined,
	format: MatchFormat
): Schemas['InsightsSummaryOut'] {
	const played = countedMatches(store, code).filter(({ match }) => match.format === format);
	const matches = played.map(summaryMatch);
	const games = played.flatMap((one) => one.games);
	const closeWon = wonBy(games, CLOSE_GAME_MARGIN);
	const closeLost = lostBy(games, CLOSE_GAME_MARGIN);
	const behind = played.filter(lostGameOne);
	const comebacks = behind.map(summaryMatch).filter((one) => one.result === 'win').length;
	const comeback = shown(behind.length, COMEBACKS_MINIMUM);
	const deciding = played.map(decidingGame);
	const decidingWon = deciding.filter((result) => result === 'win').length;
	const decidingLost = deciding.filter((result) => result === 'loss').length;
	const partners = new Set(played.flatMap((one) => one.own.filter((player) => player !== code)));
	const opponents = new Set(played.flatMap((one) => one.others));
	return {
		format,
		matches,
		close_games: wonAndLost(closeWon, closeLost, closeWon + closeLost, CLOSE_GAMES_MINIMUM),
		comebacks: {
			...comeback,
			won: comebacks,
			matches_count: behind.length,
			share: comeback.state === 'ready' ? comebacks / behind.length : null
		},
		deciding_games: wonAndLost(
			decidingWon,
			decidingLost,
			decidingWon + decidingLost,
			DECIDING_GAMES_MINIMUM
		),
		points: wonAndLost(
			sum(matches.map((one) => one.points_won)),
			sum(matches.map((one) => one.points_lost)),
			matches.length,
			POINTS_MINIMUM
		),
		streaks: streaks(matches.map((one) => one.result)),
		variety: {
			...shown(matches.length, VARIETY_MINIMUM),
			partners: format === 'singles' ? null : partners.size,
			opponents: opponents.size
		}
	};
}

/** The format a query asks for, or what is wrong with it. */
export function formatParam(
	params: URLSearchParams,
	name = 'format'
): 'singles' | 'doubles' | FieldIssue {
	const format = params.get(name);
	if (format === 'singles' || format === 'doubles') return format;
	return format === null
		? { field: `query.${name}`, code: 'missing', message: 'Field required' }
		: {
				field: `query.${name}`,
				code: 'invalid_choice',
				message: "Input should be 'singles' or 'doubles'"
			};
}

/**
 * `GET me/insights/summary`, after `get_my_insights` in the backend (backend#725): the signed-in
 * account's own matches that count in one format, with their close games, comebacks, deciding
 * games, points, streaks and variety. A match counts while it is confirmed and no hold keeps it, as
 * in `player-stats.ts`. An account with no player has every part empty. Placed after the OPEN
 * handlers, so their gates run first.
 */
export function createInsightsSummaryHandlers(store: MockStore) {
	return [
		http.get('/api/v1/me/insights/summary', ({ request, response }) => {
			const account = store.currentAccount();
			if (!account) return response.untyped(unauthorized());
			const format = formatParam(new URL(request.url).searchParams);
			if (typeof format === 'object') return response.untyped(validationError([format]));
			return response(200).json(
				insightsSummary(store, store.playerOfAccount(account.email)?.code, format),
				{ headers: { 'Cache-Control': 'no-store' } }
			);
		})
	];
}
