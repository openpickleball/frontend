import type { components } from '../../api/generated/open';
import type { FixturePrediction } from '../fixtures';
import { openHttp as http } from '../http';
import { TAMSIN } from '../player-matches';
import { unauthorized, validationError } from '../responses';
import type { MockStore } from '../store';
import { countedMatches, formatParam, shown, summaryMatch, type Side } from './insights-summary';

type Schemas = components['schemas'];
type GapOut = Schemas['RatingGapOut'];

/** The constants of `apps/insights/highlights.py` in the backend. */
const UPSETS_MINIMUM = 1;
const BEST_WINS_MINIMUM = 3;
const RATING_GAP_MINIMUM = 5;
const UPSET_CHANCE = 0.4;
const UPSETS_LIMIT = 10;
const BEST_WINS_LIMIT = 5;
const RATING_GAPS: readonly Pick<GapOut, 'name' | 'gap_from' | 'gap_to'>[] = [
	{ name: 'much_lower', gap_from: null, gap_to: -0.3 },
	{ name: 'lower', gap_from: -0.3, gap_to: -0.1 },
	{ name: 'even', gap_from: -0.1, gap_to: 0.1 },
	{ name: 'higher', gap_from: 0.1, gap_to: 0.3 },
	{ name: 'much_higher', gap_from: 0.3, gap_to: null }
];

/** `COMPARED_DECIMALS`: ratings are compared at 6 decimals, to drop float noise. */
const compared = (value: number) => Number(value.toFixed(6));

/** One match as sent, with the gap between the teams, or null when it can't be compared. */
export function ratedMatch(store: MockStore, side: Side) {
	const { match, own, others } = side;
	const listed = [...own, ...others].every((code) => {
		const player = store.playerByCode(code);
		return player !== undefined && store.isListed(player);
	});
	if (!match.prediction || !listed) return null;
	const { winChance, ownRating, opponentRating } = fromSide(match.prediction, own);
	const out: Schemas['HighlightMatchOut'] = {
		code: match.code,
		played_on: match.playedOn,
		result: summaryMatch(side).result,
		win_chance: winChance,
		opponents: others.map((code) => ({
			code,
			display_name: store.playerByCode(code)!.displayName
		})),
		opponent_rating: opponentRating,
		opponent_reliability: 64,
		provisional: false
	};
	return { out, difference: compared(opponentRating - ownRating) };
}
type RatedMatch = NonNullable<ReturnType<typeof ratedMatch>>;

/** The fixtures hold Tamsin's team's side, so the other team gets it turned around. */
function fromSide(prediction: FixturePrediction, own: string[]): FixturePrediction {
	if (own.includes(TAMSIN)) return prediction;
	const { winChance, ownRating, opponentRating } = prediction;
	return {
		winChance: winChance === null ? null : 1 - winChance,
		ownRating: opponentRating,
		opponentRating: ownRating
	};
}

/** `_is_upset`: the winning team had a chance under 40%. */
function isUpset({ out: { result, win_chance: chance } }: RatedMatch): boolean {
	if (chance === null || result === 'neither') return false;
	return (result === 'win' ? chance : 1 - chance) < UPSET_CHANCE;
}

/** `rating_gap`: a group holds its end closest to an even match, and `even` holds neither. */
const gapOf = (difference: number) =>
	difference < 0
		? RATING_GAPS.find(({ gap_to: to }) => to === null || difference <= to)
		: RATING_GAPS.findLast(({ gap_from: from }) => from === null || difference >= from);

const outs = (matches: RatedMatch[]) => matches.map((one) => one.out);
const withResult = (matches: RatedMatch[], result: Schemas['MatchResult']) =>
	matches.filter((one) => one.out.result === result);

/** `highlights`: the player's own counted matches in one format. */
function highlights(
	store: MockStore,
	code: string | undefined,
	format: Schemas['MatchFormat']
): Schemas['HighlightsOut'] {
	const counted = countedMatches(store, code).filter(({ match }) => match.format === format);
	const newest = counted
		.map((side) => ratedMatch(store, side))
		.filter((one) => one !== null)
		.reverse();
	const leftOut = counted.length - newest.length;
	const upsets = newest.filter(isUpset);
	const [upsetsWon, upsetsLost] = [withResult(upsets, 'win'), withResult(upsets, 'loss')];
	const wins = withResult(newest, 'win');
	const best = shown(wins.length, BEST_WINS_MINIMUM);
	return {
		format,
		matches_compared: newest.length,
		matches_left_out: leftOut,
		upsets: {
			...shown(upsets.length, UPSETS_MINIMUM),
			won_count: upsetsWon.length,
			lost_count: upsetsLost.length,
			matches_left_out: leftOut + newest.filter((one) => one.out.win_chance === null).length,
			won: outs(upsetsWon).slice(0, UPSETS_LIMIT),
			lost: outs(upsetsLost).slice(0, UPSETS_LIMIT)
		},
		best_wins: {
			...best,
			wins_count: wins.length,
			matches:
				best.state === 'ready'
					? outs(wins)
							.sort((a, b) => compared(b.opponent_rating) - compared(a.opponent_rating))
							.slice(0, BEST_WINS_LIMIT)
					: []
		},
		rating_gaps: RATING_GAPS.map((gap) => {
			const matches = newest.filter((one) => gapOf(one.difference) === gap);
			const won = withResult(matches, 'win').length;
			const lost = withResult(matches, 'loss').length;
			const part = shown(matches.length, RATING_GAP_MINIMUM);
			return {
				...gap,
				...part,
				matches_count: matches.length,
				won,
				lost,
				share: part.state === 'ready' && won + lost > 0 ? won / (won + lost) : null,
				provisional: false
			};
		}),
		demonstration: true
	};
}

/**
 * `GET me/insights/highlights`, after `get_my_highlights` in the backend (backend#849): the
 * signed-in account's own upsets, best wins and results by rating gap in one format. A match with
 * no `prediction`, or with an inactive player, is only counted. An account with no player has every
 * part empty. Placed after the OPEN handlers, so their gates run first.
 */
export function createHighlightsHandlers(store: MockStore) {
	return [
		http.get('/api/v1/me/insights/highlights', ({ request, response }) => {
			const account = store.currentAccount();
			if (!account) return response.untyped(unauthorized());
			const format = formatParam(new URL(request.url).searchParams);
			if (typeof format === 'object') return response.untyped(validationError([format]));
			return response(200).json(
				highlights(store, store.playerOfAccount(account.email)?.code, format),
				{ headers: { 'Cache-Control': 'no-store' } }
			);
		})
	];
}
