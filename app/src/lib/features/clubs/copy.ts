/**
 * The strings the club pages show (frontend#518): `/clubs/new`, a club's page at `/clubs/[code]`
 * and the admin pages under it, the Clubs section of Organize, and a club's invite. Those about a club's
 * picture are in `picture-copy.ts`. `club` is the club's name, `code` an
 * organizer's OPEN Code and `admin` what an admin is called: their name, or their OPEN Code. A few
 * short labels, such as Cancel and Save, are in the components.
 *
 * What the copy must not do. It never says or hints whether an invited address has an account, is an
 * admin or was invited before. It never says why a name is locked, because the backend doesn't. It never says that a club or an organizer is verified by a grant, or that a
 * club admin can record or confirm a match. On a club's page it never says or hints that a member is
 * missing from the list or the rankings, that the club checked its members, or that a member may record
 * or confirm a match, and it calls no rating there official. It never says or hints that a match was
 * left out of the club's list, or that a setting is why the list is short: `MATCHES_RULE` says only the
 * rule, at every club.
 */
import {
	AGREEMENTS_REQUIRED,
	AGREEMENTS_REQUIRED_MESSAGE,
	loadFailedText,
	waitText,
	type AppError,
	type AppErrorKind
} from '#lib/api/index.js';
import type { ReportTexts } from '#lib/features/organizer-reports/index.js';
import { FORMAT_LABELS, type MySettings } from '#lib/features/players/index.js';
import { RANKING_DEPTH, type RankingFormat } from '#lib/features/rankings/index.js';
import {
	UnclearCreate,
	type ClubProfile,
	type ClubReportReason,
	type CreateFound
} from './services.js';

export const TRY_AGAIN = 'Try again';

/** "Fenwater, North Fen", one of them, or nothing. */
export const placeOf = ({ city, region }: Pick<ClubProfile, 'city' | 'region'>): string =>
	[city, region].filter(Boolean).join(', ');

/** What the text about a failed read needs to know. */
type Refused = Pick<AppError, 'kind'> & Partial<Pick<AppError, 'code' | 'retryAfter'>>;

/** Why a read failed: the wait after a 429, a hold's own text, or `otherwise`. */
const readProblem = (error: Refused, otherwise: string): string => {
	if (error.kind === 'throttled') return tooManyRequests(error);
	return error.code === AGREEMENTS_REQUIRED ? AGREEMENTS_REQUIRED_MESSAGE : otherwise;
};

const tooManyRequests = (error: Partial<Pick<AppError, 'retryAfter'>>) =>
	`Too many requests. Try again ${waitText(error.retryAfter ?? null)}.`;

/** Why a read or a change did not go through. `notAllowed` is for a plain 403 or a 404. */
export function clubProblem(error: AppError, notAllowed: string): string {
	if (error.kind === 'throttled') return tooManyRequests(error);
	const refused = error.kind === 'forbidden' && error.code === 'forbidden';
	return refused || error.kind === 'not_found' ? notAllowed : error.message;
}

// The Clubs section of Organize.

export const CLUBS_TITLE = 'Clubs';
export const CLUBS_LOADING = 'Loading your clubs…';
export const CLUBS_ERROR = "We couldn't load your clubs.";
export const CLUBS_EMPTY_TITLE = 'No clubs yet';
export const CLUBS_EMPTY_TEXT = 'Clubs you are an admin of show here.';

// The clubs you are in, on Home and Simple Home.

export const YOUR_CLUBS = 'Your clubs';
export const HOME_CLUB = 'Home club';
/** Under a club's name in Simple view. */
export const YOUR_HOME_CLUB = 'Your home club';
export const YOUR_CLUB = 'Your club';

// Creating a club, from Settings or the Clubs section.

export const CREATE_CLUB = 'Create a club';
export const CREATE_CLUB_HINT = 'Choose which organizers can use its name';
export const CREATE_CLUB_NOTES = [
	'A club is a place or a group that plays together. You create it here and become its admin.',
	"As an admin, you choose which organizers can run Events and record matches under the club's name. Being a club admin doesn't let you record matches yourself."
] as const;
export const CLUB_NAME_LABEL = 'Club name';
export const CLUB_NAME_HINT = "Every signed-in player can see a club's name, city and region.";
export const CITY_LABEL = 'City (optional)';
export const REGION_LABEL = 'State or region (optional)';
/** The longest the backend takes (`ClubCreateIn`). */
export const CLUB_NAME_MAX = 200;
export const CLUB_PLACE_MAX = 100;
export const CREATE_CLUB_SUBMIT = 'Create club';
export const CLUB_CREATED = 'Club created';
export const ENTER_CLUB_NAME = 'Enter a name for the club.';
export const CREATE_EMAIL_UNVERIFIED = 'Verify your email address before you create a club.';
export const CREATE_LIMIT = "You're already an admin of as many clubs as one account can create.";
/**
 * No clear answer came. A second club can't be deleted, so this says to look first, by what the
 * clubs read after it found. Organize is only named as a page to go to when the player has it.
 */
export const CREATE_UNCLEAR: Record<CreateFound, string> = {
	new: "We can't tell if the club was created. Check Organize before you try again.",
	none: "No answer came back, and the club isn't in your list. Wait a moment, then try again.",
	unread:
		"We can't tell if the club was created. Reload this page before you try again. If the club was created, it's under Organize."
};
/** `none` after a server error: an answer came, but not a clear one. */
export const CREATE_FAILED_NOT_THERE =
	"Something went wrong, and the club isn't in your list. Wait a moment, then try again.";
export const NOT_SAVED = 'The club could not be saved. Try again.';

/** The fields of both club forms, in the order they show. */
export const CLUB_FIELDS = ['name', 'city', 'region'] as const;
export type ClubField = (typeof CLUB_FIELDS)[number];

/** What a refused create says for the whole form, other than about a field. */
export function createProblem(error: AppError): string {
	if (error.code === AGREEMENTS_REQUIRED) return error.message;
	if (error.code === 'create_limit') return CREATE_LIMIT;
	if (error instanceof UnclearCreate) {
		const answered = error.found === 'none' && error.kind === 'server';
		return answered ? CREATE_FAILED_NOT_THERE : CREATE_UNCLEAR[error.found];
	}
	// A plain 403 is about the email address, and a 404 is not.
	return clubProblem(error, error.kind === 'not_found' ? NOT_SAVED : CREATE_EMAIL_UNVERIFIED);
}

// A club's page for every signed-in player. It never says why a club was taken down, or that anybody
// reported it.

export const CLUB = 'Club';
export const CLUB_LOADING = 'Loading the club…';
export const clubLoadFailed = (kind: AppErrorKind | null) => loadFailedText(kind, 'this club');
export const CLUB_UNVERIFIED = "OPEN hasn't verified this club.";
export const MANAGE_CLUB = 'Manage club';
/** For its admins, here and on the admin page. Nobody else gets a taken down club. */
export const CLUB_TAKEN_DOWN = "OPEN took this club's page down. Only its admins can see it.";
/** Goes with the link. The club's name stays out: anyone can type any name. */
export const SHARE_CLUB_TEXT = 'A pickleball club on OPEN';
/** Always the live app, never the page's own origin. */
export const clubLink = (code: string) => `https://app.openpb.org/clubs/${code}`;

/** In the order the dialog lists them. */
export const REPORT_REASONS: readonly { value: ClubReportReason; label: string }[] = [
	{ value: 'pretends_to_be_another_club', label: 'It pretends to be another club' },
	{ value: 'duplicate', label: "It's a duplicate of another club" },
	{ value: 'offensive_name', label: 'Its name is offensive' },
	{ value: 'not_a_real_club', label: "It isn't a real club" },
	{ value: 'other', label: 'Something else' }
];
export const REPORT_CLUB: ReportTexts<ClubReportReason> = {
	title: 'Something wrong with this club?',
	text: "You can report it to OPEN Moderators, for example if its name is offensive or it isn't a real club.",
	button: 'Report this club',
	dialogTitle: 'Report this club',
	reasons: REPORT_REASONS,
	note: "The club's admins never learn that it was reported. A report doesn't change anything by itself. OPEN Moderators review it and decide what to do.",
	states: {
		sent: 'You reported this club. OPEN Moderators will review it.',
		exists: 'You already have an open report on this club. OPEN Moderators will review it.',
		unavailable: "This club can't be reported now."
	}
};

// Joining a club, leaving it, and the home club.

/** What a confirm asks, and what will change. */
export type ConfirmText = { title: string; means: string[] };

export const JOIN = 'Join';
export const LEAVE = 'Leave';
export const SET_HOME_CLUB = 'Set as home club';
export const REMOVE_HOME_CLUB = 'Remove as home club';
/** In place of Join, for an account with no player. */
export const JOIN_NEEDS_PROFILE = 'Finish your player profile to join';
export const CHANGE_WHO_SEES = 'Change who sees your clubs';

const IN_THE_LIST = "in the club's list of members";
/** A member with these settings is in the club's list. */
export const isListed = ({ privacy }: MySettings): boolean =>
	privacy.club === 'signed_in' && privacy.search === 'signed_in';
/** A listed member with these settings can be in the club's rankings, once their rating is settled. */
export const isRanked = (settings: MySettings): boolean =>
	isListed(settings) && settings.privacy.ranking === 'signed_in';
/**
 * The player's matches at a club can be in its list, for an adult. Player search and being a member have
 * no part in it (backend ADR 0176).
 */
export const isInMatches = ({ nameLocked, privacy }: MySettings): boolean =>
	!nameLocked && privacy.club === 'signed_in';
const IN_THE_MATCHES =
	"Matches you play at the club can also show here with your name, if every player in them shows their clubs. That's so whether you join or not.";
/** Who will see the player: from their own settings, or what it depends on when those are unknown. */
function whoSees(settings: MySettings | null): string[] {
	if (settings === null) {
		return [
			`Your settings for clubs, player search and rankings decide whether other players see you ${IN_THE_LIST}, its rankings and its matches.`
		];
	}
	const matches = isInMatches(settings) ? [IN_THE_MATCHES] : [];
	if (isListed(settings)) {
		const listed = "Every signed-in player can see your name in the club's list of members.";
		const ranked = `${listed} If you're in OPEN's rankings, they can also see you in the club's rankings, with your rating.`;
		return [isRanked(settings) ? ranked : listed, ...matches];
	}
	if (settings.nameLocked) {
		return [`You won't be ${IN_THE_LIST} or its matches. You can show your clubs from age 18.`];
	}
	return settings.privacy.club === 'private'
		? [`Your clubs are hidden, so you won't be ${IN_THE_LIST} or its matches.`]
		: [`You're not in player search, so you won't be ${IN_THE_LIST}.`, ...matches];
}
export const joinText = (club: string, settings: MySettings | null): ConfirmText => ({
	title: `Join ${club}?`,
	means: [...whoSees(settings), 'Nobody at the club approves new members.']
});

const HOME_CLUB_ENDS = "It's your home club, so you'll have no home club.";
/**
 * `isHome` is null when the app doesn't know the home club. `down` is for a club that OPEN took down,
 * which nobody can join.
 */
export const leaveClubText = (club: string, isHome: boolean | null, down = false): ConfirmText => ({
	title: `Leave ${club}?`,
	means: [
		...(isHome === null ? ["If it's your home club, you'll have no home club."] : []),
		...(isHome ? [HOME_CLUB_ENDS] : []),
		...(down ? [] : ['You can join again at any time.'])
	]
});
export const replaceHomeText = (club: string, other: string): ConfirmText => ({
	title: `Make ${club} your home club?`,
	means: [`It replaces ${other}. You stay a member of both.`]
});

/** For a member's own eyes: why they aren't in the list of members. Null when they are, or it isn't known. */
export function unlistedNote(settings: MySettings | null): string | null {
	if (settings?.privacy.club === 'private') {
		return `You're a member. Your clubs are hidden, so you're not ${IN_THE_LIST}.`;
	}
	if (settings?.privacy.search === 'private') {
		return `You're a member. You're not in player search, so you're not ${IN_THE_LIST}.`;
	}
	return null;
}

export const youJoined = (club: string) => `You joined ${club}.`;
export const youLeft = (club: string) => `You left ${club}.`;
export const homeClubSet = (club: string) => `${club} is your home club.`;
export const HOME_CLUB_REMOVED = 'You have no home club now.';
/** The player left in another tab or on another device. */
export const notMember = (club: string) => `You're not a member of ${club} any more.`;
/** The club could not be read again, with nothing changed. */
export const clubNotRead = (error: Refused) =>
	readProblem(error, loadFailedText(error.kind, 'this club'));
/** The backend's limit (`CLUBS_PER_PLAYER`), which it enforces. */
export const CLUB_LIMIT_TEXT =
	"You're in 10 clubs, the most a player can be in. Leave one to join this one.";
export const NOT_THROUGH = "That didn't go through. Try again.";
export const UNSURE = "We can't tell if that worked. Reload the page to check.";
/** The same, once the club's page is gone too. */
export const UNSURE_GONE = "We can't tell if that worked.";
export const joinNotAllowed = (club: string) => `You can't join ${club} right now.`;
export const leaveClubNotAllowed = (club: string) => `You can't leave ${club} right now.`;
export const homeClubNotAllowed = "You can't change your home club right now.";

// A club's members.

export const MEMBERS_TITLE = 'Members';
/**
 * "12 members", in the header. Nothing for none: a member who isn't in the list would read that there
 * are 0 beside "You're a member."
 */
export const memberCountText = (count: number) =>
	count === 0 ? '' : `${count} ${count === 1 ? 'member' : 'members'}`;
export const MEMBERS_LOADING = 'Loading the members…';
export const membersLoadFailed = (error: Refused) =>
	readProblem(error, loadFailedText(error.kind, 'the members'));
export const MEMBERS_EMPTY = 'No members to show.';
export const MEMBERS_SEARCH_LABEL = 'Search members by name';
export const SEARCHING = 'Searching…';
export const SHOW_MORE = 'Show more';
export const MORE_FAILED = "More members didn't load.";
/** The answer to a search, once per answer. */
export function matchCountText(count: number): string {
	if (count === 0) return 'No name in this list matches.';
	return count === 1 ? '1 name matches.' : `${count} names match.`;
}

// A club's rankings.

export const RANKINGS_TITLE = 'Rankings';
/** The list's name for a screen reader. */
export const rankingsLabel = (format: RankingFormat) => `${FORMAT_LABELS[format]} rankings`;
export const RANKINGS_LOADING = 'Loading the rankings…';
export const rankingsLoadFailed = (error: Refused) =>
	readProblem(error, loadFailedText(error.kind, 'the rankings'));
/** It never says why, or that anybody was left out. */
export const rankingsEmpty = (format: RankingFormat) =>
	`No ${FORMAT_LABELS[format]} rankings to show for this club.`;
export const MORE_RANKED_FAILED = "More players didn't load.";
/** Once the list ends there. */
export const RANKINGS_DEPTH_NOTE = `Rankings list at most the top ${RANKING_DEPTH} players.`;

// A club's matches.

export const MATCHES_TITLE = 'Matches';
/** The list's name for a screen reader. */
export const MATCHES_LABEL = 'Matches at this club';
/**
 * Always there, at every club and in every state: it says the rule, never that this club's list left a
 * match out (Decision 7a in `plans/club-page/plan.md`).
 */
export const MATCHES_RULE =
	'Only confirmed matches where every player shows their clubs are listed here.';
export const MATCHES_LOADING = 'Loading the matches…';
export const matchesLoadFailed = (error: Refused) =>
	readProblem(error, loadFailedText(error.kind, 'the matches'));
/** It never says why, or that nobody has played there. */
export const MATCHES_EMPTY = 'No matches to show for this club.';
export const MORE_MATCHES_FAILED = "More matches didn't load.";

// A club's admin page.

export const DETAILS_TITLE = 'Details';
export const NO_PLACE = 'No city or region yet';
/** An organizer's members pick the club from a list. The code is for when the app can't get it. */
export const CLUB_CODE_USE =
	"When an organizer you allow creates an Event, it picks the club from a list. Someone who doesn't get the list can enter this code instead.";
export const CLUB_TWO_FACTOR_TITLE = 'Turn on two-factor sign-in to manage this club.';
export const CLUB_TWO_FACTOR_TEXT =
	"Club admins need it, because they decide who can use the club's name.";

export const EDIT = 'Edit';
export const EDIT_TITLE = 'Edit this club';
export const CLUB_SAVED = 'Club saved';
export const NAME_LOCKED =
	"This club's name is in use on OPEN, so it can't be changed here. Only OPEN can change it. You can still change the city and region.";
export const editNotAllowed = (club: string) =>
	`You can't change ${club} right now. You may not be an admin any more.`;

export const ORGANIZERS_TITLE = 'Organizers';
export const ORGANIZERS_SUMMARY =
	"Choose which organizers can run Events and record matches under the club's name.";
export const MANAGE_ORGANIZERS = 'Manage organizers';
export const ADMINS_TITLE = 'Admins';
export const ADMINS_SUMMARY = 'See who manages the club, and invite or remove an admin.';
export const MANAGE_ADMINS = 'Manage admins';

// The organizers page.

export const ORGANIZERS_LOADING = 'Loading the organizers…';
export const organizersLoadFailed = (kind: AppErrorKind) =>
	loadFailedText(kind, 'these organizers');
export const organizersNotShown = (club: string) =>
	`We can't show you the organizers of ${club}. You may not be an admin any more.`;
export const organizersIntro = (club: string): string[] => [
	`Organizers on this list can run Events and record matches under ${club}'s name.`,
	"This doesn't verify an organizer. OPEN does that separately, and it decides whether their matches count."
];
export const organizersEmpty = (club: string) =>
	`No organizer can use ${club}'s name. Allow one below.`;
export const allowedSince = (date: string) => `Allowed since ${date}`;

export const ALLOW_TITLE = 'Allow an organizer';
export const ORGANIZER_CODE_LABEL = "Organizer's OPEN Code";
export const ORGANIZER_CODE_HINT =
	'It starts with G. The organizer finds it on their Organize page.';
export const ALLOW_ORGANIZER = 'Allow organizer';
export const ENTER_ORGANIZER_CODE = "Enter the organizer's OPEN Code.";
export const ORGANIZER_UNKNOWN =
	"We couldn't find an organizer with this code. Check it with the organizer.";
export const ORGANIZER_LISTED = 'This organizer is on the list already.';
export const organizerAllowed = (code: string, club: string) =>
	`${code} can now use ${club}'s name.`;
export const allowNotAllowed = (club: string) =>
	`You can't allow an organizer for ${club} right now. You may not be an admin any more.`;

export const STOP = 'Stop';
export const stopText = (code: string, club: string): ConfirmText => ({
	title: `Stop ${code}?`,
	means: [
		`They can't add Events or matches under ${club}'s name any more, not even in an Event that names it already.`,
		'Events and matches already recorded stay as they are.'
	]
});
export const organizerStopped = (code: string, club: string) =>
	`${code} can't use ${club}'s name any more.`;
export const stopNotAllowed = (code: string, club: string) =>
	`You can't stop ${code} right now, so it can still use ${club}'s name. You may not be an admin any more.`;

// The admins page.

export const ADMINS_LOADING = 'Loading the admins…';
export const adminsLoadFailed = (kind: AppErrorKind) => loadFailedText(kind, 'these admins');
export const adminsNotShown = (club: string) =>
	`We can't show you the admins of ${club}. You may not be an admin any more.`;
export const ADMINS_INTRO =
	'Every admin can edit the club, manage its admins and choose its organizers. Admins need two-factor sign-in.';
export const NO_PLAYER_WHY = "This admin has no player profile yet, so you can't remove them here.";
export const NO_PLAYER_WHY_YOU = "You have no player profile yet, so you can't leave here.";
export const tooManyInvites = (club: string) =>
	`${club} has too many open invites. Wait until some are accepted or run out, then try again.`;
export const inviteNotAllowed = (club: string) =>
	`You can't invite anyone for ${club} right now. You may not be an admin any more.`;

export const removeText = (admin: string, club: string): ConfirmText => ({
	title: `Remove ${admin} from ${club}?`,
	means: [
		`${admin} can't manage ${club} any more. Invites they sent stop working.`,
		'They can only come back with a new invite.'
	]
});
/** About the role only: an admin who gives it up can still be a member of the club. */
export const leaveText = (club: string): ConfirmText => ({
	title: `Stop being an admin of ${club}?`,
	means: [
		`You can't manage ${club} any more. Invites you sent stop working.`,
		'Only another admin can undo this, with a new invite.'
	]
});
export const adminGone = (admin: string, club: string) =>
	`${admin} is no longer an admin of ${club}.`;
export const youLeftAdmins = (club: string) => `You're no longer an admin of ${club}.`;
export const lastAdmin = (club: string) =>
	`${club} must keep an admin with two-factor sign-in. Invite another admin, or ask one to turn on two-factor sign-in first.`;
export const removeNotAllowed = (admin: string, club: string) =>
	`You can't remove ${admin} right now. You may not be an admin of ${club} any more.`;
export const leaveNotAllowed = (club: string) =>
	`You can't stop being an admin of ${club} right now. You may not be one any more.`;

// The page a club's invite email links to.

export const ACCEPT_CLUB_TITLE = 'Club invite';
/** True for every club: which one it is, the page learns only from the accept. */
export const ACCEPT_CLUB_MEANS =
	'If you accept, you become an admin of the club on OPEN. You can then edit it, manage its admins and choose which organizers can use its name.';
export const ACCEPT_CLUB_REFUSED: string[] = [
	'It works once, for 7 days, and only for the address it was sent to.',
	'Sign in with that address, and verify it if you have not. If that is done, ask the club for a new invite.'
];
export const ALREADY_ADMIN = 'You are an admin of this club already.';
export const nowClubAdmin = (club: string) => `You are now an admin of ${club}.`;
export const clubNeedsTwoFactor = (club: string) =>
	`You need two-factor sign-in to manage ${club}.`;
export const GO_TO_CLUB = 'Go to the club';
