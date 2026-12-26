import { api as appApi, unwrap, type ApiOption, type OpenComponents } from '#lib/api/index.js';
import type { MatchFormat } from '#lib/domain/index.js';
import { OwnFormatView } from './own-format-view.svelte.js';
import { nullOn404 } from './services.js';
import type { HighlightMatch, Highlights } from './types.js';

/** The opponents' reliability is left out: it comes as a number, with no level to show. */
const toMatch = (dto: OpenComponents['schemas']['HighlightMatchOut']): HighlightMatch => ({
	code: dto.code,
	playedOn: dto.played_on,
	winChance: dto.win_chance,
	opponents: dto.opponents.map((opponent) => opponent.display_name),
	opponentRating: dto.opponent_rating
});

/**
 * Your upsets, best wins and results by rating gap in `format`, from `GET me/insights/highlights`
 * (`get_my_highlights`). It always answers for the signed-in player, whichever page asks, so only
 * your own page may ask. `null` on a 404: the operation never sends one, so the backend doesn't
 * have it yet. Everything is as sent. Throws an `AppError` for anything else. Not in `services.ts`,
 * which is part of what Home downloads first.
 */
export async function fetchMyHighlights(
	format: MatchFormat,
	{ api = appApi }: ApiOption = {}
): Promise<Highlights | null> {
	return nullOn404(async () => {
		const dto = await unwrap(
			api.open.GET('/api/v1/me/insights/highlights', { params: { query: { format } } })
		);
		const { upsets, best_wins: bestWins } = dto;
		return {
			format: dto.format,
			matchesCompared: dto.matches_compared,
			matchesLeftOut: dto.matches_left_out,
			upsets: {
				state: upsets.state,
				wonCount: upsets.won_count,
				lostCount: upsets.lost_count,
				matchesLeftOut: upsets.matches_left_out,
				won: upsets.won.map(toMatch),
				lost: upsets.lost.map(toMatch)
			},
			bestWins: {
				state: bestWins.state,
				minimum: bestWins.minimum,
				needed: bestWins.needed,
				winsCount: bestWins.wins_count,
				matches: bestWins.matches.map(toMatch)
			},
			ratingGaps: dto.rating_gaps.map((gap) => ({
				name: gap.name,
				gapFrom: gap.gap_from,
				gapTo: gap.gap_to,
				state: gap.state,
				minimum: gap.minimum,
				needed: gap.needed,
				matchesCount: gap.matches_count,
				won: gap.won,
				lost: gap.lost,
				share: gap.share
			})),
			demonstration: dto.demonstration
		};
	});
}

/** Your highlights in the picked format, for your own Insights page (frontend#799). */
export class HighlightsView extends OwnFormatView<Highlights> {
	constructor(fetch: (format: MatchFormat) => Promise<Highlights | null> = fetchMyHighlights) {
		super((_player, format) => fetch(format));
	}
}
