import type { OpenComponents } from '#lib/api/index.js';
import type { MatchFormat, PlayerCode } from '#lib/domain/index.js';
import type { ReliabilityLevel } from '#lib/ui/reliability-meter/index.js';

/**
 * The details an account gave at sign-up, while they wait for the player to confirm or replace
 * them, from `GET me/signup-details` (backend ADR 0094). They wait when the password changed
 * before the email was verified, so they may not be the player's own.
 */
export type SignupDetails = {
	firstName: string;
	lastName: string;
	birthYear: number;
	birthMonth: number;
	genderDivision: 'mens' | 'womens';
	/** Empty when not given at sign-up. */
	city: string;
	region: string;
	/** The player's own estimate of their rating, as the backend wrote it. Null when not given. */
	estimatedRating: string | null;
};

/**
 * A player's profile picture: the URLs of its 128 and 512 pixel squares, as the backend sent them
 * (`PlayerPictureOut`). Each is a same-origin API route that changes with every new picture and
 * answers 404 once the picture is replaced, removed or hidden from the viewer.
 */
export type Picture = { small: string; large: string };

/**
 * How sending a picture ended. `saved`: it shows now. `retry`: not saved, and the player may try again
 * in the crop. `over`: trying again there can't help, so the crop closes and the section says why.
 */
export type PictureOutcome = 'saved' | 'retry' | 'over';

/** Why a player reports another player's picture. The backend's `PictureReportReason`. */
export type PictureReportReason = OpenComponents['schemas']['PictureReportReason'];

/** The signed-in account's own player, from `GET me/player` (backend#124). */
export type MyPlayer = {
	code: PlayerCode;
	displayName: string;
	/** The first name the backend holds, or empty when it holds none. Never split from `displayName`. */
	firstName: string;
	/**
	 * The player's own doubles division from their details, `doubles_women` or `doubles_men`, or
	 * null when none is set. The Ratings tab offers it after Overall and Mixed (frontend#408).
	 */
	division: DivisionFormat | null;
	/**
	 * Where the player plays, as the backend holds it: empty when not set. Rankings offers these
	 * as the player's own areas (frontend#449) and sends them back unchanged.
	 */
	city: string;
	region: string;
	/** The player's own picture, or null when they have none or pictures are off. */
	picture: Picture | null;
	/** The player's birth year and month, as the backend holds them. Only the share card reads them. */
	birthYear?: number;
	birthMonth?: number;
};

/** A gender as the rating format it rates. */
export type DivisionFormat = 'doubles_women' | 'doubles_men';

/**
 * Another player as the signed-in player sees them, from `GET players/{code}` (`get_player`).
 * Only what the backend sent: the city and region are `null` when the player keeps them private
 * and when they are empty, and the answer never tells the two apart.
 */
export type PlayerProfile = {
	/** The OPEN Code as the backend sent it. */
	code: string;
	/** The name other players see, as the backend built it. */
	displayName: string;
	city: string | null;
	region: string | null;
	/** `mens` or `womens`, or null when hidden or not known. Never "Hidden". */
	genderDivision: string | null;
	/** The age in whole years, or null when hidden, under 18, not known or not sent. */
	age: number | null;
	/** The picture, or null when the player has none or their settings hide it from the viewer. */
	picture: Picture | null;
};

/**
 * A section of another player's profile that another feature fills, such as the match feed. The
 * page waits for `load` with the ratings before it shows the profile, so the section never shows
 * and then vanishes. `load` never rejects: the section keeps its own failure and shows it.
 */
export type ProfileSection = {
	load: (code: string) => Promise<unknown>;
	cancel: () => void;
};

/** A rating pool, such as singles or mixed doubles. The backend's `RatingFormat`. */
export type RatingFormat = OpenComponents['schemas']['RatingFormat'];

/** One format's current rating, as the backend sent it. */
export type Rating = {
	format: RatingFormat;
	value: number;
	/** 0 to 100: the reliability earned in OPEN. */
	reliability: number;
	/** The backend's plain label for that reliability: new, building or reliable. */
	reliabilityLevel: ReliabilityLevel;
	/** False until the rating rests on enough matches to be established. */
	established: boolean;
	/** True while the rating engine is a demonstration package. */
	demonstration: boolean;
	/** ISO 8601 timestamp. */
	updatedAt: string;
	/**
	 * Matches that counted toward this rating, as the backend sent it. `null` when the backend
	 * holds it back: another player sees it only on singles and doubles.
	 */
	matchesPlayed: number | null;
	/** Calendar date ("2026-11-02") of the last counted match, or `null` as for `matchesPlayed`. */
	lastPlayed: string | null;
	/**
	 * 0 to 100, as the rating lookup sent it: the share of the other ranked players in the format
	 * rated lower. `null` when the backend sent none (a rating not established or provisional, a
	 * player out of rankings, or too few ranked players) and from every other read. The app never
	 * works one out.
	 */
	percentile: number | null;
	/**
	 * What would bring the rating to Reliable. `null` or missing when the backend sent none: a rating
	 * not updated since it began to, or an older backend.
	 */
	reliabilityPath?: ReliabilityPath | null;
};

/**
 * What the backend's engine estimates would bring a rating to Reliable (backend#567). Each count is
 * kept as sent. The target it aims at is left out, because the app compares nothing with it.
 */
export type ReliabilityPath = {
	/** More matches needed when everyone else in them is new to the player, or `null` for no count. */
	newContacts: number | null;
	/** More matches needed with and against the same people, or `null` for no count. */
	sameContacts: number | null;
	/** More matches needed from a tournament, a league or verified recreational play. */
	verifiedNeeded: number;
	/** True when more matches alone can't get there, because of who the player plays. */
	connectivityCapped: boolean;
	/** The match both counts assume. */
	assumedMatch: {
		type: OpenComponents['schemas']['MatchType'];
		bestOf: number;
		/** The points each game goes to. */
		gameTarget: number;
	};
};

/** Who may see a profile detail: other signed-in players, or only the player. The backend's `Visibility`. */
export type Visibility = OpenComponents['schemas']['Visibility'];

/**
 * How the name other players see shows the last name: in full ("First Last") or as an initial
 * ("First L."). The backend's `NameFormat`. The backend builds the name: the app never does.
 */
export type NameFormat = OpenComponents['schemas']['NameFormat'];

/**
 * The profile details that have a visibility setting. The name has none: it is always shown, in
 * the player's `NameFormat`. So are the confirmed matches, the rating history and the current
 * ratings, to every signed-in player (backend ADR 0097). `club` covers every club the
 * player is in, the home club and the member lists (backend ADR 0173), and clubs' lists of matches,
 * also at clubs the player isn't in (backend ADR 0177). A club's rankings list a member only while
 * `club`, `search` and `ranking` are all signed_in (backend ADR 0175). `gender_division` also hides the mixed, men's and women's
 * doubles ratings and their rating history from other players, since those formats name it.
 * `age_group` covers the age in years. `search` is `search_visibility`: signed_in to appear in
 * player search, private to be left out. `ranking` and `area_ranking` choose which rankings the
 * player is in (backend ADR 0077): signed_in to be listed, private to be left out. They change no
 * rating. Only singles and doubles have rankings (backend ADR 0103), so there is no division
 * ranking setting. `picture` is `picture_visibility`: who sees the profile picture. `search`,
 * `city_region`, `gender_division`, `ranking` and `club` can't be widened before 18 (`LOCKED_BEFORE_18`),
 * and the backend refuses widening `picture` before 18 too.
 */
export type VisibilityKey =
	| 'stats'
	| 'club'
	| 'city_region'
	| 'gender_division'
	| 'age_group'
	| 'search'
	| 'ranking'
	| 'area_ranking'
	| 'picture';

/** The privacy settings: who sees each detail, and `name`, the backend's `name_format`. */
export type Privacy = Record<VisibilityKey, Visibility> & { name: NameFormat };

export type PrivacyKey = keyof Privacy;

/** What the player can change on their own profile, from `GET me/player` (backend#124). */
export type MySettings = {
	/** The name other players see, as the backend built it. */
	displayName: string;
	/** True while the name must stay "First L." (13 to 17). The backend decides. */
	nameLocked: boolean;
	privacy: Privacy;
	/**
	 * True when the picture setting matters: the player has a picture or may upload one. While
	 * pictures are off, neither holds, so the switch stays out of sight.
	 */
	pictureRelevant: boolean;
};

/**
 * Every profile detail OPEN holds about the signed-in player, from `GET me/player`. Only the city
 * and region and the picture can be changed in the app, and the estimated rating only removed: the
 * names and the birth and gender details are set at sign-up (backend ADR 0062).
 */
export type MyProfile = {
	/** The name other players see, as the backend built it. */
	displayName: string;
	/** True while the last name must show as an initial (13 to 17). The backend decides. */
	nameLocked: boolean;
	/** 1 to 12. */
	birthMonth: number;
	birthYear: number;
	/** `mens`, `womens`, or empty when not set. */
	genderDivision: string;
	/** Empty when not set. */
	city: string;
	/** Empty when not set. */
	region: string;
	/** The player's own estimate of their rating, as the backend wrote it. Null for none. */
	estimatedRating: string | null;
	/** The player's own picture, or null when they have none or pictures are off. */
	picture: Picture | null;
	/**
	 * Whether the player may upload a picture now. False while pictures are off, while the player
	 * is 13 to 17 or their birth month and year are not known, and after a moderator blocked
	 * uploads. The backend decides.
	 */
	pictureUploadAllowed: boolean;
};

/** Where the player plays, to save. `null` clears it. */
export type PlaceChange = { city: string | null; region: string | null };

/** A change to send. Only what changes. */
export type MySettingsChange = {
	privacy?: Partial<Privacy>;
};

/** Which emails the player gets, by the backend's own names, from `GET me/player`. */
export type EmailChoices = { recorded_match_emails: boolean; rating_change_emails: boolean };

export type EmailKey = keyof EmailChoices;

/** A player's current ratings, one per format they have one in, in the profile's format order. */
export type PlayerRatings = {
	ratings: Rating[];
	/** The backend says every number is a demonstration. */
	demonstration: boolean;
};

/** What caused a change to a rating. The backend's `RatingChangeKind`. */
export type RatingChangeKind = OpenComponents['schemas']['RatingChangeKind'];

/** One change to a player's rating in one format, as the backend sent it. */
export type RatingChange = {
	format: RatingFormat;
	kind: RatingChangeKind;
	/** The rating after the change. For a `removed` change, the rating that was removed. */
	value: number;
	/** 0 to 100: the reliability earned in OPEN. */
	reliability: number;
	/** The backend's plain label for that reliability: new, building or reliable. */
	reliabilityLevel: ReliabilityLevel;
	established: boolean;
	demonstration: boolean;
	/** ISO 8601 timestamp: when the change was recorded. */
	recordedAt: string;
	/**
	 * The OPEN Code of the match behind a live update, as sent. Null for a recount or a removal,
	 * and for a match the viewer may not see.
	 */
	match: string | null;
	/** The change a live update made, as sent. Null for a recount or a removal. */
	delta: number | null;
};

/** One page of a player's rating history, newest first. */
export type RatingHistoryPage = {
	items: RatingChange[];
	/** How many changes there are in all. */
	count: number;
	/**
	 * How many rows the backend sent on this page, before the ones the app does not know were left
	 * out. Set only when some were left out, so a page of unknown rows is not taken for an empty
	 * one. `items.length` when not set.
	 */
	sent?: number;
};

/**
 * A player's stats in one format, from counted matches only, as the backend sent them. A tied
 * match counts as played but is neither a win nor a loss, so `wins + losses` can be less than
 * `matchesPlayed`. A null average means the backend had none to give: show nothing, never 0.
 */
export type FormatStats = {
	format: RatingFormat;
	matchesPlayed: number;
	wins: number;
	losses: number;
	gamesPlayed: number;
	pointsWon: number;
	pointsLost: number;
	averagePointsWonPerGame: number | null;
	averagePointsLostPerGame: number | null;
	/** 0 to 100. */
	pointsWonPercentage: number | null;
	/**
	 * The plain mean of the partners' current ratings in this format. Null for singles, and when
	 * no rating the viewer may see counts. Show it only with `averagePartnerReliability`.
	 */
	averagePartnerRating: number | null;
	/** 0 to 100: the mean reliability of the same partners. Null exactly when the rating is. */
	averagePartnerReliability: number | null;
	/** As `averagePartnerRating`, for the opponents. */
	averageOpponentRating: number | null;
	/** As `averagePartnerReliability`, for the opponents. */
	averageOpponentReliability: number | null;
	/** True while the rating engine is a demonstration package. */
	demonstration: boolean;
};

/** A player's stats, one entry per format with a counted match, in the profile's format order. */
export type PlayerStats = {
	formats: FormatStats[];
	/** The backend says every rating behind these is a demonstration. */
	demonstration: boolean;
};

/**
 * Matches played, won and lost, from counted matches only, as the backend sent them. A tied match
 * counts as played but as neither a win nor a loss, so `wins + losses` can be less than
 * `matchesPlayed`.
 */
export type WinLossRecord = {
	matchesPlayed: number;
	wins: number;
	losses: number;
};

/** A player in a record, as sent. `code` is null for the item of hidden players. */
export type RecordPlayer = {
	code: string | null;
	displayName: string;
};

/**
 * Your team's results with one partner against what the ratings predicted, as sent (frontend#800).
 * It rates neither player.
 */
export type PartnershipResults = {
	/** The mean, over the matches compared, of the share of points won minus the one predicted. Null under the backend's minimum. */
	averageDifference: number | null;
	matchesCompared: number;
	/** How many more matches it takes for an average, 0 once there is one. */
	needed: number;
	demonstration: boolean;
};

/** A player's record with one partner, in counted doubles matches of every format, as sent. */
export type PartnerRecord = WinLossRecord & {
	partner: RecordPlayer;
	/** Only in your own list. Null on the item of hidden partners. */
	versusExpected?: PartnershipResults | null;
};

/**
 * A player's partners, from `GET players/{code}/stats/partners`, in the order the backend sent
 * them: most matches first, then most wins, then code, and every hidden partner merged into one
 * "Deleted player" or "Inactive player" item with a null code, last. Empty when no doubles
 * match has counted.
 */
export type PartnerStats = {
	partners: PartnerRecord[];
};

/** How much a part of your insights has to show. The backend decides it. */
export type ShownState = OpenComponents['schemas']['ShownState'];

/** How a match ended for you: `neither` with equal games won, or with no game. */
export type MatchResult = OpenComponents['schemas']['MatchResult'];

/** One of your matches in the picked format, from your side (frontend#788). */
export type InsightsMatch = {
	code: string;
	/** The date played, `YYYY-MM-DD`. Kept as text so no time zone shifts it. */
	playedOn: string;
	result: MatchResult;
	pointsWon: number;
	pointsLost: number;
};

/** What you won and lost of one thing, as sent: close games, or points. */
export type WonAndLost = {
	state: ShownState;
	/** How many it takes for the part to be ready. */
	minimum: number;
	/** How many more it takes, 0 once it is ready. */
	needed: number;
	won: number;
	lost: number;
	/** What you won, from 0 to 1. Null until the part is ready, or with nothing to divide. */
	share: number | null;
};

/**
 * The best of 3 or 5 matches in which your team lost game 1, as sent. The ones not won are not all
 * lost: a match can end with equal games won.
 */
export type Comebacks = {
	/** Counts `matchesCount`, as `needed` does. */
	state: ShownState;
	minimum: number;
	needed: number;
	/** The ones your team won. */
	won: number;
	/** All of them, whatever the result. */
	matchesCount: number;
	/** `won` out of `matchesCount`, from 0 to 1. Null until the part is ready. */
	share: number | null;
};

/** Your runs of wins and losses, as sent. Its state counts matches. A `neither` match ends a run. */
export type Streaks = {
	state: ShownState;
	minimum: number;
	needed: number;
	/** What the run up to your newest match is of. Null when that match is `neither`, or with none. */
	currentResult: MatchResult | null;
	currentLength: number;
	/** The most wins in a row, 0 with no win. */
	bestWin: number;
};

/** How many different players you played with and against, as sent. Its state counts matches. */
export type Variety = {
	state: ShownState;
	minimum: number;
	needed: number;
	/** Null for singles. */
	partners: number | null;
	opponents: number;
};

/** Your own matches in one format, oldest first, and what they add up to (frontend#788). */
export type InsightsSummary = {
	format: MatchFormat;
	matches: InsightsMatch[];
	/** Counts games: those won by 1 or 2 points. */
	closeGames: WonAndLost;
	/** Left out when the backend doesn't send it. */
	comebacks?: Comebacks;
	/** Counts deciding games. Left out when the backend doesn't send it. */
	decidingGames?: WonAndLost;
	/** Counts points, and its state counts matches. */
	points: WonAndLost;
	streaks: Streaks;
	variety: Variety;
};

/**
 * One of your matches against what the ratings predicted, from your team's side, as sent
 * (frontend#798). A share is of the match's points, from 0 to 1, not a chance to win.
 */
export type PerformanceMatch = {
	code: string;
	/** The date played, `YYYY-MM-DD`. Kept as text so no time zone shifts it. */
	playedOn: string;
	expectedShare: number;
	/** The share the engine rated your team on. */
	actualShare: number;
	/** The actual share minus the expected one, as the backend worked it out. */
	difference: number;
};

/** Your matches of the last year in one format against what the ratings predicted, as sent. */
export type Performance = {
	format: MatchFormat;
	/** Oldest first. */
	matches: PerformanceMatch[];
	matchesCompared: number;
	/** Matches that count and can't be compared. The backend doesn't say why. */
	matchesLeftOut: number;
	/** How many compared matches it takes for an average. */
	minimum: number;
	/** How many more it takes, 0 once there is one. */
	needed: number;
	/** Null under the minimum. */
	averageDifference: number | null;
	demonstration: boolean;
};

/** One of your matches in your highlights, as sent (frontend#799). */
export type HighlightMatch = {
	code: string;
	/** The date played, `YYYY-MM-DD`. Kept as text so no time zone shifts it. */
	playedOn: string;
	/** Your own team's chance to win just before the match, 0 to 1, whoever won. Null for none. */
	winChance: number | null;
	/** The names of who you played against, one or two. */
	opponents: string[];
	/** The other team's rating just before the match. */
	opponentRating: number;
};

/** Matches won by the team with the lower chance, for you and against you. */
export type Upsets = {
	state: ShownState;
	/** All of them. The lists hold only the newest. */
	wonCount: number;
	lostCount: number;
	/** Matches that count and were not checked for upsets: the outer ones, and maybe more. */
	matchesLeftOut: number;
	/** Newest first. */
	won: HighlightMatch[];
	lost: HighlightMatch[];
};

/** Your wins against the highest rated teams. */
export type BestWins = {
	state: ShownState;
	minimum: number;
	needed: number;
	winsCount: number;
	/** Highest rated first. Empty until the state is `ready`. */
	matches: HighlightMatch[];
};

/** Your results against teams rated about this much above or below yours. */
export type RatingGap = {
	name: string;
	/** The other team's rating minus yours. Null for an open end. */
	gapFrom: number | null;
	gapTo: number | null;
	state: ShownState;
	minimum: number;
	needed: number;
	/** Those with no winner included. */
	matchesCount: number;
	won: number;
	lost: number;
	/** Won out of won and lost, 0 to 1. Null under the minimum, and when no match had a winner. */
	share: number | null;
};

/** Your upsets, best wins and results by rating gap in one format, over all time, as sent. */
export type Highlights = {
	format: MatchFormat;
	matchesCompared: number;
	/** Matches that count and can't be compared. The backend doesn't say why. */
	matchesLeftOut: number;
	upsets: Upsets;
	bestWins: BestWins;
	/** The other team's rating from the lowest next to yours to the highest. */
	ratingGaps: RatingGap[];
	demonstration: boolean;
};

/** One of your matches on the match map, with the other team's rating just before it. */
export type MappedMatch = {
	code: string;
	/** The date played, `YYYY-MM-DD`. Kept as text so no time zone shifts it. */
	playedOn: string;
	result: MatchResult;
	/** In doubles, the mean of the two players', as sent. */
	opponentRating: number;
};

/** Your matches in one format by the other team's rating, from `GET me/insights/match-map`. */
export type MatchMap = {
	format: MatchFormat;
	state: ShownState;
	/** How many it takes for the map to show. */
	minimum: number;
	/** How many more it takes, 0 once it shows. */
	needed: number;
	/** Matches with ratings to show, listed or not. */
	matchesCompared: number;
	/** Matches that count and are never listed. The backend doesn't say why. */
	matchesLeftOut: number;
	/** Matches older than the ones listed. */
	olderMatchesCount: number;
	/** The newest ones, oldest first. Empty until `state` is `ready`. */
	matches: MappedMatch[];
	demonstration: boolean;
};

/** Where your rating is among the players counted in one group, or why there is no answer. */
export type GroupStanding = {
	/** Null when there is a `reason`. */
	standing: OpenComponents['schemas']['Standing'] | null;
	/** The group's name in the chart, as sent: "30 to 39", `mens`. Null without a standing. */
	group: string | null;
	/** The calendar date of the monthly chart. Null without a standing. */
	releasedOn: string | null;
	/** Null when there is a `standing`. */
	reason: OpenComponents['schemas']['NoStanding'] | null;
};

/** Your own standing by age and by division in one format, each apart (frontend#1001). */
export type GroupStandings = {
	format: MatchFormat;
	age: GroupStanding;
	division: GroupStanding;
	demonstration: boolean;
};

/** A rating as it was stored at one time, as sent. */
export type StoredRating = {
	value: number;
	reliabilityLevel: ReliabilityLevel;
	demonstration: boolean;
};

/** Your ratings before and after a year or a month in one format. OPEN sends no difference between them. */
export type YearRating = {
	format: MatchFormat;
	/** You had no rating from before the period, so `before` is your first of it. */
	firstRated: boolean;
	/** Null when your first rating of the period is also the one in `after`. */
	before: StoredRating | null;
	after: StoredRating;
};

/**
 * What every recap counts: your own confirmed matches that are not on hold, singles and doubles
 * together (frontend#807). Not "matches that count": a report that an organizer or an app confirmed
 * is in it before a player on each team confirms it.
 */
export type RecapCounts = {
	/** Counts matches. */
	state: ShownState;
	minimum: number;
	needed: number;
	matchesPlayed: number;
	daysPlayed: number;
	/** The most wins in a row, 0 with no win. */
	bestWinStreak: number;
	/** Games won by 1 or 2 points. */
	closeGames: { won: number; lost: number };
	/** Your most frequent doubles partner, never named. Null with no doubles. */
	partner: { matchesTogether: number; doublesMatches: number } | null;
};

/** One calendar year of your own matches. */
export type SeasonRecap = RecapCounts & {
	year: number;
	/** Empty unless `state` is `ready`. A format can be missing for good. */
	ratings: YearRating[];
};

/** One calendar month of your own matches (frontend#915). `month` is from 1 to 12. */
export type MonthRecap = SeasonRecap & { month: number };

/** Your own matches of one event, whatever their dates (frontend#915). It has no ratings. */
export type EventRecap = RecapCounts & { event: { code: string; name: string } };

/** Who a share card is for (frontend#805): the display name, drawn only when the player says so. */
export type Sharer = { name: string | null };

/**
 * A player's record against one opponent, from that player's side, from
 * `GET players/{code}/stats/head-to-head/{opponent_code}`. Counted matches on opposite teams only,
 * as sent. Doubles counts every doubles format together.
 */
export type HeadToHead = {
	opponent: RecordPlayer;
	overall: WinLossRecord;
	singles: WinLossRecord;
	doubles: WinLossRecord;
};

/** Your record against one of the opponents you met most (frontend#917). */
export type FrequentOpponent = HeadToHead & {
	/** The date of your newest match against them (`YYYY-MM-DD`). Null for the item of hidden players. */
	lastMetOn: string | null;
};

/**
 * The opponents you met most, from `GET me/insights/opponents`, in the order the backend sent them:
 * most matches first, then the one met last. Every opponent whose account is inactive or deleted is
 * merged into one item with a null code, last. Empty unless `state` is `ready`.
 */
export type FrequentOpponents = {
	state: ShownState;
	/** How many matches against an opponent it takes to list them. */
	minimum: number;
	/** How many more it takes against the opponent met most. 0 when ready. */
	needed: number;
	opponents: FrequentOpponent[];
};

/** What a milestone counts: matches, wins in a row, different partners or different opponents. */
export type MilestoneKind = OpenComponents['schemas']['MilestoneKind'];

/** A milestone you reached (frontend#919). */
export type Milestone = {
	kind: MilestoneKind;
	/** The number you reached, such as 10. */
	target: number;
	/** The date played of the match that reached it (`YYYY-MM-DD`). */
	reachedOn: string;
};

/** The next milestone of one kind. */
export type UpcomingMilestone = {
	kind: MilestoneKind;
	/** The number to reach. */
	target: number;
	/** How many you have now. For `win_streak`, the run you are on now, not your best one. */
	count: number;
	/** How many more it takes. */
	needed: number;
};

/** Your milestones, from `GET me/insights/milestones`: singles and doubles together, as sent. */
export type Milestones = {
	state: ShownState;
	/** How many matches it takes for the first one. */
	minimum: number;
	/** How many more it takes. 0 when ready. */
	needed: number;
	/** Newest first. */
	reached: Milestone[];
	/** The next one of each kind, closest first. Without a kind whose last one you reached. */
	upcoming: UpcomingMilestone[];
};

/** One highest rating (frontend#365): the rating right after one match, as sent. */
export type HighRating = {
	rating: number;
	/** The rating's reliability right after that match, 0 to 100. */
	reliability: number;
	/** The date played of that match (`YYYY-MM-DD`), or null when the viewer doesn't get it. */
	reachedOn: string | null;
	demonstration: boolean;
};

/** A player's two highs in one format. */
export type FormatPeaks = {
	/** From the matches in the window, or null when none of them counts. */
	windowPeak: HighRating | null;
	lifetimeHigh: HighRating;
};

/** A player's highest ratings, from `GET players/{code}/peak-ratings`. */
export type PeakRatings = {
	code: string;
	/** How many days the window goes back. */
	windowDays: number;
	/** The lowest reliability a match must leave the player with to count, as sent. */
	minimumReliability: number;
	/** Without a format in which the player has no high. */
	formats: { singles?: FormatPeaks; doubles?: FormatPeaks };
};

/** One day you played, and how many of your matches that day count toward ratings. */
export type ActivityDay = {
	/** The date played, as recorded with the matches (`YYYY-MM-DD`). */
	date: string;
	matches: number;
};

/**
 * Your matches that count on each day from `start` to `end`, both included (frontend#790). Singles
 * and doubles together. A day with none is left out, and the oldest day is first.
 */
export type Activity = {
	start: string;
	end: string;
	days: ActivityDay[];
};
