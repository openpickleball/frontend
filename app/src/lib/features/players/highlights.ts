/**
 * The words of "Highlights" on your own Insights page (frontend#799): your upsets, your best wins
 * and your results by how strong the other team was. Every chance, rating, count, share and group
 * is the backend's, only rounded for display. An upset the player lost is "for the other team":
 * nothing here calls it a loss.
 */
import type { MatchFormat } from '#lib/domain/index.js';
import type { ChartColumn, ChartRow, ChartState, ChartUnlockProps } from '#lib/ui/chart/index.js';
import { shareText } from './how-you-play.js';
import { FORMAT_LABELS, formatPlayedOn, formatRating } from './ratings.js';
import type { BestWins, HighlightMatch, Highlights, RatingGap, Upsets } from './types.js';

export const HIGHLIGHTS_TITLE = 'Highlights';

const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;

/** What a side is called: a team, or in Singles a player. */
const opponent = (format: MatchFormat) => (format === 'singles' ? 'player' : 'team');

/** What shows in place of the groups with no match compared. No text says why. */
export const nothingCompared = ({ format, matchesLeftOut }: Highlights) =>
	matchesLeftOut > 0
		? `None of your ${FORMAT_LABELS[format]} matches can be compared right now.`
		: `You have no ${FORMAT_LABELS[format]} matches that count yet.`;

/** The last line of the section, once a match is compared. */
export function highlightsNote({ matchesLeftOut }: Highlights): string {
	return [
		'These values can change when ratings are recalculated.',
		matchesLeftOut === 1 && "1 more match that counts isn't compared.",
		matchesLeftOut > 1 && `${matchesLeftOut} more matches that count aren't compared.`
	]
		.filter(Boolean)
		.join(' ');
}

/** "Oren Blackwood and Nell Reyes". */
export const opponentNames = ({ opponents }: HighlightMatch) => opponents.join(' and ');

// Upsets

export const UPSETS_TITLE = 'Upsets';
export const UPSETS_WON = 'Upsets you won';
export const upsetsLost = (format: MatchFormat) => `Upsets for the other ${opponent(format)}`;

/**
 * What an upset is. Then how many matches were not checked for one, as sent, when there are more
 * than the section's own note counts.
 */
export function upsetsNote({
	format,
	matchesLeftOut,
	upsets: { matchesLeftOut: notChecked }
}: Highlights): string {
	const note = `An upset is a match won by a ${opponent(format)} with less than a 40% chance, going by the ratings just before it.`;
	if (notChecked <= matchesLeftOut) return note;
	return `${note} ${plural(notChecked, "match that counts wasn't", "matches that count weren't")} checked for upsets.`;
}

const upsets = (count: number) => plural(count, 'upset', 'upsets');

export function upsetsSummary({ wonCount, lostCount }: Upsets, format: MatchFormat): string {
	const went = `went to the other ${opponent(format)}`;
	if (wonCount === 0) return `${upsets(lostCount)} ${went}.`;
	const other = lostCount > 0 ? `, and ${lostCount} ${went}` : '';
	return `You won ${upsets(wonCount)}${other}.`;
}

export const upsetsUnlock = (format: MatchFormat): ChartUnlockProps => ({
	text: `No upsets in your ${FORMAT_LABELS[format]} matches yet.`,
	unlock: 'The first one shows here.'
});

/**
 * "31.4%". A chance that rounds onto the limit of an upset, 40% for the winner and so 60% for the
 * other team, says which side of the limit it is on, so a row never contradicts what an upset is.
 */
function chanceText(winChance: number): string {
	const text = shareText(winChance);
	if (text === '40.0%') return 'just under 40%';
	return text === '60.0%' ? 'just over 60%' : text;
}

/** "8 Nov 2026 · Your team's chance was 31.4%", or "Your chance was" in Singles. */
export const upsetRow = ({ playedOn, winChance }: HighlightMatch, format: MatchFormat) =>
	winChance === null
		? formatPlayedOn(playedOn)
		: `${formatPlayedOn(playedOn)} · ${format === 'singles' ? 'Your' : "Your team's"} chance was ${chanceText(winChance)}`;

/** Under a list that doesn't hold all of them. */
export const newestListed = (listed: number) => `Your newest ${listed} are listed.`;

// Best wins

export const BEST_WINS_TITLE = 'Best wins';

export const bestWinsSummary = (format: MatchFormat) =>
	`Your wins against the highest-rated ${opponent(format)}s.`;

/** "8 Nov 2026 · Team rating 4.12", or "Rating 4.12" for one player. */
export const bestWinRow = ({ playedOn, opponentRating }: HighlightMatch, format: MatchFormat) =>
	`${formatPlayedOn(playedOn)} · ${format === 'singles' ? 'Rating' : 'Team rating'} ${formatRating(opponentRating)}`;

export const bestWinsNote = (format: MatchFormat) =>
	`Ratings are from just before each match.${format === 'singles' ? '' : " In doubles, a team's rating is the average of its two players'."}`;

export function bestWinsUnlock(
	{ state, minimum, needed, winsCount }: BestWins,
	format: MatchFormat
): ChartUnlockProps {
	const label = FORMAT_LABELS[format];
	if (state === 'empty') {
		return {
			text: `You have no ${label} wins we can compare yet.`,
			unlock: `Your best wins show here after ${minimum}.`
		};
	}
	return {
		text: `You have ${plural(winsCount, `${label} win`, `${label} wins`)} we can compare.`,
		unlock: `Your best wins show here after ${needed} more.`
	};
}

// Results by opponent strength

export const GAPS_TITLE = 'Results by opponent strength';
export const GAPS_COLUMNS: readonly ChartColumn[] = [
	{ key: 'opponents', label: 'Opponents' },
	{ key: 'matches', label: 'Matches', align: 'end' },
	{ key: 'won', label: 'Won', align: 'end' },
	{ key: 'lost', label: 'Lost', align: 'end' },
	{ key: 'share', label: 'Share won', align: 'end' }
];

export const gapsCaption = (format: MatchFormat) =>
	`Your ${FORMAT_LABELS[format]} results by opponent strength`;

/** The API has the weakest opponents first. */
export const strongestFirst = ({ ratingGaps }: Highlights) => ratingGaps.toReversed();

const size = (gap: number | null) => Math.abs(gap ?? 0);

/** Where the group's opponents are next to you, from its ends as sent: "0.1 to 0.3" and "above". */
function gapParts({ gapFrom, gapTo }: RatingGap): {
	range: string;
	side: 'above' | 'below' | null;
} {
	if (gapFrom === null) return { range: `${size(gapTo)} or more`, side: 'below' };
	if (gapTo === null) return { range: `${size(gapFrom)} or more`, side: 'above' };
	if (gapFrom < 0 && gapTo > 0) return { range: `within ${size(gapTo)}`, side: null };
	return gapFrom < 0
		? { range: `${size(gapTo)} to ${size(gapFrom)}`, side: 'below' }
		: { range: `${size(gapFrom)} to ${size(gapTo)}`, side: 'above' };
}

/** "0.1 to 0.3 above" or "Within 0.1". */
export function gapName(gap: RatingGap): string {
	const { range, side } = gapParts(gap);
	return side === null ? `W${range.slice(1)}` : `${range} ${side}`;
}

/** Only a group with enough matches and a winner in some has a bar: a few never look like a trend. */
export const hasBar = ({ state, share }: RatingGap) => state === 'ready' && share !== null;

/** What a group without a bar says. */
export function gapText({ state, needed, matchesCount, won, lost }: RatingGap): string {
	if (state === 'empty') return 'No matches yet.';
	if (state === 'ready') return `${matchesCount} matches, none with a winner.`;
	return `Won ${won}, lost ${lost}. ${plural(needed, 'more match', 'more matches')} to show a bar.`;
}

export const gapsState = ({ ratingGaps }: Highlights): ChartState =>
	ratingGaps.some(hasBar) ? 'full' : 'sparse';

/** The strongest opponents you have a share against, in one sentence. */
export function gapsSummary(highlights: Highlights): string {
	const gap = strongestFirst(highlights).find(hasBar);
	if (!gap) return '';
	const { range, side } = gapParts(gap);
	const singles = highlights.format === 'singles';
	const you = singles ? 'you' : 'yours';
	const where = side === null ? `${range} of ${you}` : `${range} ${side} ${you}`;
	const matches = plural(gap.won + gap.lost, 'match', 'matches');
	return `Against ${singles ? 'players' : 'teams'} rated ${where}, ${singles ? 'you' : 'your team'} won ${gap.won} of ${matches} with a winner (${shareText(gap.share!)}).`;
}

/**
 * What there is without any bar, and what unlocks one. A group with enough matches and no winner has
 * none, so nothing promises one after that many then.
 */
export function gapsUnlock({ format, matchesCompared, ratingGaps }: Highlights): ChartUnlockProps {
	const label = FORMAT_LABELS[format];
	const text = `You have ${plural(matchesCompared, `${label} match`, `${label} matches`)} we can compare.`;
	if (ratingGaps.some((gap) => gap.state === 'ready' && !hasBar(gap))) return { text };
	const minimum = plural(ratingGaps[0]?.minimum ?? 0, 'match', 'matches');
	return { text, unlock: `A group gets a bar after ${minimum} in it.` };
}

export const gapRows = (highlights: Highlights): ChartRow[] =>
	strongestFirst(highlights).map((gap) => ({
		key: gap.name,
		cells: [
			gapName(gap),
			String(gap.matchesCount),
			String(gap.won),
			String(gap.lost),
			gap.share === null ? '-' : shareText(gap.share)
		]
	}));
