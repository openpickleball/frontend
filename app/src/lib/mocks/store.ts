/**
 * The mock backend's state and rules, with no MSW in it.
 *
 * One store stands for one browser session: one signed-in account, one pending
 * sign-up, the matches recorded so far. Handlers (`handlers/`) turn requests into
 * calls on it and its results into responses. The rules follow the backend source:
 *
 * - `apps/matches/api.py`, `services.py` and `workflow.py` for matches,
 * - `apps/players/api.py` for the match list and its privacy rules,
 * - django-allauth headless with this backend's settings (email and password,
 *   mandatory verification by link) for accounts. Sign-up also takes the birth month and
 *   year, the gender division, the names, an optional city and region, and the agreements.
 *   A new account keeps those details (`MockAccount.signupDetails`, the backend's
 *   `SignupHold` row, ADR 0094) with a marker of its sign-up password. Verifying the login
 *   address creates the player from them while that password stands; a reset or change
 *   first leaves them waiting for `GET me/signup-details`. The session holds them too
 *   (`signupHold`), for a new and a taken address alike, and keeps the refusal flag
 *   (`signupRefused`), which `POST me/player` sets too. Logout drops only the session's copy.
 * - `apps/players/api.py` and `schemas.py` for `me/player`, `me/signup-details` and the
 *   public profile. The create confirms the stored details with a body that has no profile
 *   field, replaces them with one that has, and without them reads the session's hold, then
 *   the body.
 *
 * - `apps/events/api.py` and `apps/clubs/api.py` for the organizer's Events and club grants.
 * - `report_organizer` (backend#271) for reports of an organizer to OPEN Moderators.
 * - The profile picture operations (backend ADR 0107): made-up SVGs from
 *   `mock-pictures.ts`, the upload and age rules, `picture_visibility` and picture reports.
 * - `apps/matches/api.py` (`create_results_file`, `get_results_file`) for CSV results files,
 *   processed by `results-csv.ts`.
 * - `apps/partners/linking_api.py` for the Log in with OPEN consent calls (ADR 0115) and the
 *   connected apps (ADR 0117).
 *
 * State is plain data (no Maps, no classes), so `snapshot` and `restore` can keep it in
 * `sessionStorage` across a page reload in the browser.
 */
import type { components } from '../api/generated/open';
import { ALPHABET, buildCode, normalizeCode, parsePlayerCode } from '../domain/codes';
import { canonicalEmailSchema, emailError, normalizeEmail } from '../domain/schemas';
import { earliestPlayedOn, validateMatch, type Issue } from '../domain/scores';
import { PRIVATE_PLAYER_NAME } from '../domain/mappers';
import { RESULTS_FILE_MAX_BYTES } from '../domain/results-file';
import type { GameTarget } from '../domain/models';
import {
	ACCOUNTS,
	AGREEMENT_VERSIONS,
	APPLICATION_GRANTS,
	BRACKENMOOR,
	CAPTAIN_EMAIL,
	CLUBS,
	EVENTS,
	LINKED_APPS,
	LINK_REQUESTS,
	MANY_MATCHES_PLAYERS,
	MATCHES,
	MEMBER_PLAYERS,
	MINOR_PLAYER,
	MOCK_KEYS,
	MOCK_PASSWORD,
	MOCK_RECOVERY_CODES,
	NO_BIRTH_DATE_PLAYER,
	MOCK_TOTP_CODE,
	MOCK_TOTP_SECRET,
	NOTIFICATIONS,
	ORGANIZERS,
	OTHER_SESSIONS,
	PLATFORMS,
	PLAYERS,
	RANKING_PLAYERS,
	RANKING_PRIVACY,
	RATINGS,
	RATING_HISTORY,
	STATS,
	UNVERIFIED_EMAIL,
	VERIFIED_EMAIL,
	rankingRatings,
	type AgreementName,
	type FixtureAccount,
	type FixtureApplicationGrant,
	type FixtureEvent,
	type FixtureLinkRequest,
	type FixtureLinkedApp,
	type FixtureMembership,
	type FixtureRankingPlayer,
	type FixtureVerificationRequest,
	type PlayerKey,
	type RatingsByFormat,
	type StatsByFormat
} from './fixtures';
import {
	ageGroup,
	AGE_REFUSAL,
	displayNameFor,
	isFutureMonth,
	isMinor,
	isNameFormatLocked,
	isOldEnough,
	missingIssues,
	nameFormatIssues,
	privacyNullIssues,
	profileIssues,
	shownAge,
	widenBefore18Issues,
	signupNameIssues,
	type NameFormat,
	type PlayerCreateIn,
	type PlayerUpdateIn,
	type ProfileValues
} from './player-rules';
import { processResultsCsv, type CsvMatch } from './results-csv';
import { viewAsIssues } from './validation';
import { PICTURE_SIZES, pictureSvg, type PictureSize } from './mock-pictures';

type Schemas = components['schemas'];
type MatchOut = Schemas['MatchOut'];
type MyMatchOut = Schemas['MyMatchOut'];
type MyMatchState = Schemas['MyMatchState'];
type MatchCreateIn = Schemas['MatchCreateIn'];
type MyPlayerOut = Schemas['MyPlayerOut'];
type DataExportOut = Schemas['DataExportOut'];
type PlayerProfileOut = Schemas['PlayerProfileOut'];
type PrivacyOut = Schemas['PrivacyOut'];
type PlayerRatingsOut = Schemas['PlayerRatingsOut'];
type PlayerRatingLookupOut = Schemas['PlayerRatingLookupOut'];
type PlayerStatsOut = Schemas['PlayerStatsOut'];
type PagedRatingHistoryItemOut = Schemas['PagedRatingHistoryItemOut'];
type RatingHistoryItemOut = Schemas['RatingHistoryItemOut'];
type EventOut = Schemas['EventOut'];
type ResultsFileOut = Schemas['ResultsFileOut'];
type ResultsRowOut = Schemas['ResultsRowOut'];
type EventCreateIn = Schemas['EventCreateIn'];
type EventUpdateIn = Schemas['EventUpdateIn'];
type OrganizerClubGrantOut = Schemas['OrganizerClubGrantOut'];
type MatchEventOut = Schemas['MatchEventOut'];
type MatchClubOut = Schemas['MatchClubOut'];
type AgreementStatusOut = Schemas['AgreementStatusOut'];
type LinkRequestOut = components['schemas']['LinkRequestOut'];
type MemberRole = Schemas['MemberRole'];
type OrganizerMemberOut = Schemas['OrganizerMemberOut'];
type OrganizerApplicationOut = Schemas['OrganizerApplicationOut'];
type LinkedAppOut = components['schemas']['LinkedAppOut'];

/** An Event in the store: the fixture's shape, with its creation order for the tie-break. */
export type MockEvent = FixtureEvent & { seq: number };

/** The backend's default `OPEN_PUBLIC_PROFILE_URL`: `profile_url` is this and the code. */
const PUBLIC_PROFILE_URL = 'https://openpb.org/players/';

/** Recovery codes: all of them, the ones used, and whether the unused ones were shown. */
export type MockRecoveryCodes = {
	codes: string[];
	used: string[];
	createdAt: number;
	/** Shown once (`MFA_RECOVERY_CODES_SHOW_ONCE`): after that, the list comes back empty. */
	viewed: boolean;
};

/**
 * A passkey (backend ADR 0056). `id` is the opaque id the API names it by, never the credential
 * id. `credentialId` is the credential's own id, which a passkey login finds it by. Times are in
 * seconds since the epoch.
 */
export type MockPasskey = {
	id: string;
	credentialId: string;
	name: string;
	createdAt: number;
	lastUsedAt: number | null;
};

/** What a WebAuthn challenge is for: adding a passkey, or one of the three ways to use one. */
export type WebauthnPurpose = 'add' | 'login' | 'authenticate' | 'reauthenticate';

export type MockAccount = {
	email: string;
	password: string;
	verified: boolean;
	active: boolean;
	/** Two-factor (TOTP), and when it was turned on (seconds since the epoch). */
	totp?: { secret: string; createdAt: number };
	recoveryCodes?: MockRecoveryCodes;
	/** Its passkeys. Older snapshots have none. */
	passkeys?: MockPasskey[];
	organizers?: FixtureMembership[];
	/**
	 * Until when a new member of a verified organizer has no authority there, by organizer code
	 * (the New Member Hold, backend ADR 0057). No answer says it. Older snapshots have none.
	 */
	organizerHolds?: Record<string, string>;
	/** Must have two-factor: stands in for staff and moderators (ADR 0043). */
	mfaRequired?: boolean;
	/** A staff account: `DELETE accounts/me` answers 409. */
	staff?: boolean;
	/**
	 * A new login address waiting for its link (`account/email`): the unverified, non-primary
	 * address of allauth's `ACCOUNT_CHANGE_EMAIL`. The login stays `email` until it is confirmed.
	 */
	pendingEmail?: string;
	/**
	 * The agreement versions it accepted (backend ADR 0082). Left out: it accepted the current
	 * ones, as every account made at sign-up has.
	 */
	accepted?: Record<AgreementName, number>;
	/**
	 * Stands for the backend's password marker (`get_session_auth_hash`): a new number each time
	 * a password is set. Left out for a seeded account's password.
	 */
	passwordStamp?: number;
	/** The details kept from sign-up until the player exists. Older snapshots have none. */
	signupDetails?: StoredSignupDetails;
};

/**
 * The browser session. `stage` is `mfa` while a login waits for its code: nobody is signed in
 * then. `mfaAt` is when the session last passed two-factor and `reauthAt` when it last
 * reauthenticated, in seconds since the epoch. `reauthMethod` is how it did that last time.
 */
export type MockSession = {
	email: string;
	at: number;
	stage: 'mfa' | null;
	mfaAt: number | null;
	reauthAt: number | null;
	/** Older snapshots have none, which counts as the password. */
	reauthMethod?: 'password' | 'mfa';
	/** `DELETE accounts/me` attempts this session made. Older snapshots have none. */
	deleteAttempts?: number;
	/** The session's opaque id in the session list. Older snapshots have none. */
	id?: string;
};

/**
 * A CSV results file and its report, worked out at upload (`results-csv.ts`). `reads` counts the
 * uploader's reads: the first shows it pending, part way through, and later ones show it done.
 * `recorded` keys each recorded row's match, so a later upload of the same match is a duplicate.
 */
export type MockResultsFile = {
	code: string;
	event: string;
	uploader: string;
	gameTarget: number;
	location: string;
	createdAt: string;
	processedAt: string;
	reads: number;
	status: 'done' | 'failed';
	error: string | null;
	rows: ResultsRowOut[];
	/** `body` is the row as `create_match` takes a match. Older snapshots have none. */
	recorded: { key: string; match: string; body?: CsvMatch }[];
};

/** A results upload's refusal after the form checks: the step-up (403), 404 and 413. */
export type ResultsUploadResult =
	| { ok: true; file: MockResultsFile }
	| { ok: false; kind: 'reauthenticate' | 'not_found' | 'too_large' };

/** A signed-in session on another device. `createdAt` is in seconds since the epoch. */
export type MockOtherSession = {
	email: string;
	id: string;
	userAgent: string;
	ip: string;
	createdAt: number;
};

/**
 * An in-app notification (backend ADR 0075). `match` is a match's OPEN Code, or null for
 * `data_export_ready`. Times are in seconds since the epoch, and `readAt` is null while unread.
 */
export type MockNotification = {
	email: string;
	handle: string;
	kind: components['schemas']['NotificationKind'];
	match: string | null;
	createdAt: number;
	readAt: number | null;
};

/** One row of `GET auth/sessions`, as the backend's `SessionsResponse` builds it. */
export type MockSessionOut = {
	id: string;
	user_agent: string;
	ip: string;
	created_at: number;
	is_current: boolean;
};

/** The id a session saved before session ids existed gets. */
const LEGACY_SESSION_ID = 'mock-session-current';

/** The current session's IP address in the list: a documentation address (RFC 5737). */
export const MOCK_CURRENT_IP = '192.0.2.10';

/** allauth's `ACCOUNT_REAUTHENTICATION_TIMEOUT`: a reauthentication counts for 300 seconds. */
export const REAUTHENTICATION_SECONDS = 300;

/** `DELETE accounts/me` attempts a session may make before it is throttled (a 429). */
export const DELETE_ACCOUNT_ATTEMPTS = 5;

/** Data export requests an account may make before it is throttled (a 429), a few a day. */
export const DATA_EXPORT_REQUESTS = 3;

/** Organizer reports an account may send before it is throttled (a 429), a few a day. */
export const ORGANIZER_REPORTS_A_DAY = 5;

/**
 * A report of an organizer: the organizer, the reason and when. `email` is the account key the
 * store keys everything by. Nothing else about the reporter is kept.
 */
export type MockOrganizerReport = {
	email: string;
	organizer: string;
	reason: Schemas['OrganizerReportReason'];
	createdAt: string;
};

/** `report_organizer`: the report, or why there is none. */
export type OrganizerReportResult =
	{ ok: true; report: MockOrganizerReport } | { ok: false; kind: 'not_found' | 'conflict' };

/** Picture uploads an account may send before it is throttled (a 429), a few a day. */
export const PICTURE_UPLOADS_A_DAY = 10;

/** Picture reports an account may send before it is throttled (a 429), a few a day. */
export const PICTURE_REPORTS_A_DAY = 10;

/** The largest picture file the backend takes (5 MiB). A larger body is a 413. */
export const PICTURE_MAX_BYTES = 5 * 1024 * 1024;

/** The picture file types the backend takes. Anything else is a 422. */
const PICTURE_TYPES: readonly string[] = ['image/jpeg', 'image/png', 'image/webp'];

/**
 * A report of a player's picture: the reported player, the reason and when. `email` is the
 * account key the store keys everything by. Nothing else about the reporter is kept, and the
 * player never learns who reported them. Mock reports never close.
 */
export type MockPictureReport = {
	email: string;
	player: string;
	reason: Schemas['PictureReportReason'];
	createdAt: string;
};

/** `upload_my_player_picture`: the player with the new picture, or why there is none. */
export type PictureUploadResult =
	| { ok: true; player: MockPlayer }
	| { ok: false; kind: 'not_found' | 'forbidden' | 'too_large' | 'invalid' };

/** `report_player_picture`: the report, or why there is none. */
export type PictureReportResult =
	{ ok: true; report: MockPictureReport } | { ok: false; kind: 'not_found' | 'conflict' };

/** Invites an account may send before it is throttled (a 429), in a day. */
export const ORGANIZER_INVITES_A_DAY = 20;

/** Open invites an organizer may have (`ORGANIZER_OPEN_INVITES_LIMIT`), and how long each lasts. */
const ORGANIZER_OPEN_INVITES_LIMIT = 50;
const ORGANIZER_INVITE_DAYS = 7;
/** How long a new member of a verified organizer waits (`ORGANIZER_NEW_MEMBER_HOLD_HOURS`). */
const NEW_MEMBER_HOLD_HOURS = 24;
const INVITE_KEY_MAX_LENGTH = 128;
const HOUR_MS = 60 * 60 * 1000;

/** Organizers an account may be an admin of and still create one (`ORGANIZER_CREATE_LIMIT_PER_ACCOUNT`). */
export const ORGANIZER_CREATE_LIMIT = 5;

/** `create_organizer`: the new membership, or why there is none. */
export type OrganizerCreateResult =
	{ ok: true; membership: FixtureMembership } | { ok: false; kind: 'unverified' | 'conflict' };

type OrganizerVerificationRequestIn = Schemas['OrganizerVerificationRequestIn'];
type OrganizerVerificationFormOut = Schemas['OrganizerVerificationFormOut'];
type OrganizerVerificationChecksOut = Schemas['OrganizerVerificationChecksOut'];

/** An open verification request. The form it came with is never kept: the API can't return it. */
export type MockVerificationRequest = FixtureVerificationRequest & {
	/** Whether the form named a website: only then does the domain check run (and fail here). */
	website: boolean;
	/** The form as submitted. Fixture requests have none, so the mock shows a made-up one. */
	form?: OrganizerVerificationFormOut;
	/** The host of the website the form named, if it named one. */
	websiteHost?: string | null;
	/** Reads of the request until the background checks report. 0 means none are running. */
	running: number;
	/** Check runs and answers in the last hour, shared by the organizer's admins. */
	runs: number;
};

/** Check runs and answers an organizer may start in an hour (a few, as the backend limits them). */
export const VERIFICATION_RUNS_PER_HOUR = 3;

export type VerificationResult<T> =
	| { ok: true; value: T }
	| { ok: false; kind: 'mfa_required' | 'not_found' | 'conflict' | 'throttled' | 'validation' };

/** The authenticator types this backend supports (`MFA_SUPPORTED_TYPES`). */
export const MFA_TYPES = ['totp', 'recovery_codes', 'webauthn'] as const;

/** A two-factor method: TOTP or a passkey (backend `has_mfa`, ADR 0056). */
export function hasMfa(account: MockAccount): boolean {
	return Boolean(account.totp) || (account.passkeys?.length ?? 0) > 0;
}

/** The authenticator types an account has, as allauth lists them in a two-factor flow. */
export function mfaTypesOf(account: MockAccount): (typeof MFA_TYPES)[number][] {
	return MFA_TYPES.filter((type) =>
		type === 'totp'
			? Boolean(account.totp)
			: type === 'recovery_codes'
				? Boolean(account.recoveryCodes)
				: (account.passkeys?.length ?? 0) > 0
	);
}

/** Text as base64url, without padding. */
function base64url(bytes: Uint8Array): string {
	let text = '';
	for (const byte of bytes) text += String.fromCharCode(byte);
	return btoa(text).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
}

/** The JSON a base64url text holds, or undefined. */
function base64urlJson(value: unknown): unknown {
	if (typeof value !== 'string' || !/^[\w-]*$/.test(value)) return undefined;
	try {
		return JSON.parse(atob(value.replaceAll('-', '+').replaceAll('_', '/')));
	} catch {
		return undefined;
	}
}

const now = () => Date.now() / 1000;

export type MockPlayer = {
	code: string;
	/** Built from `firstName`, `lastName` and `privacy.name_format`, as the backend builds it. */
	displayName: string;
	accountEmail: string | null;
	/** The names given at signup. `""` when unknown, as `MyPlayerOut` sends them. */
	firstName: string;
	lastName: string;
	/** Null with `birthMonth` when a moderator removed the birth date. */
	birthYear: number | null;
	birthMonth: number | null;
	genderDivision: string;
	city: string;
	region: string;
	privacy: PrivacyOut;
	/**
	 * The made-up profile picture: its version, which is part of its URLs and changes with every
	 * upload. Left out or null for none. Older snapshots have none.
	 */
	picture?: { version: string } | null;
};

export type MockDecision = { player: string; decision: 'confirm' | 'dispute' | 'withdraw' };

export type MockMatch = {
	code: string;
	status: MatchOut['status'];
	format: MatchOut['format'];
	playedOn: string;
	bestOf: MatchOut['best_of'];
	scoringType: MatchOut['scoring_type'];
	gameTarget: MatchOut['game_target'];
	/** The win-by and the score cap. Left out for 2 and none. Older snapshots have neither. */
	winBy?: MatchOut['win_by'];
	scoreCap?: MatchOut['score_cap'];
	teamA: string[];
	teamB: string[];
	games: { a: number; b: number }[];
	submittedBy: string | null;
	/** Creation order, the tie-break after the date when the list is sorted. */
	seq: number;
	/** When the match was submitted, as an ISO time. */
	createdAt: string;
	decisions: MockDecision[];
	/**
	 * The status a disputed match had when its dispute began, which a withdraw of the last open
	 * dispute goes back to (the backend reads it from the `match.dispute` Audit Event). Pending
	 * when not set.
	 */
	disputedFrom?: 'pending' | 'confirmed';
	/**
	 * Where the current disputed period starts: the index in `decisions` of the dispute that made
	 * the match disputed. A dispute before it belongs to an earlier period, which was settled. Set
	 * only while the match is disputed. Without it, as in the fixtures, every dispute not withdrawn
	 * is open.
	 */
	disputedSince?: number;
	/** Set while a possible duplicate hold keeps the match from counting. */
	hold?: MockHold;
	/**
	 * The Event the match was recorded under, as `MatchOut` sends it. Players can't correct a
	 * match with an Event or a Club: `correct_match` answers 404. `matchOut` sends null when unset.
	 */
	event?: MatchEventOut;
	/** The Club the match names, as `MatchOut` sends it. Null in `matchOut` when unset. */
	club?: MatchClubOut;
	/**
	 * The app that sent the match, with no Event. As for an Event or a Club, its players can't
	 * correct it. `matchOut` sends null when unset.
	 */
	sentByApp?: { name: string };
	/** The code of the match this one corrects, as `corrects` links them in the backend. */
	corrects?: string;
	/** The code of the results file that recorded the match. */
	resultsFile?: string;
	/** Recorded during the organizer's trial, so its organizer can't change it, even later. */
	trial?: true;
	/** A dispute on this match was settled, by an organizer or by a correction. */
	settledDispute?: true;
	/**
	 * When the Event's organizer voided the match itself, as an ISO time. Only such a void of a match
	 * that was not disputed may be disputed (`organizer_voided_at`, backend ADR 0131).
	 */
	organizerVoidedAt?: string;
	/** The players' disputes of that void, oldest first. */
	voidDisputes?: MockVoidDispute[];
	/** The account whose repeat of the match, as an organizer, moved it from pending to confirmed. */
	confirmedBy?: string;
	/** The change the match made to the fixture player's rating (`MyMatchOut.rating_change`). */
	ratingDelta?: number;
};

/** One player's dispute of an organizer's void (`matches.VoidDispute`). Open while `outcome` is null. */
export type MockVoidDispute = {
	player: string;
	/** An ISO time. */
	openedAt: string;
	outcome: Schemas['VoidDisputeOutcome'] | null;
};

/** How many days a void can be disputed (`VOID_DISPUTE_WINDOW_DAYS`). */
const VOID_DISPUTE_WINDOW_DAYS = 30;
/** How many days a dispute waits for the organizer (`MATCH_DISPUTE_EXPIRY_DAYS`). */
const VOID_DISPUTE_EXPIRY_DAYS = 30;

/**
 * A possible duplicate hold on a match with no Event (ADR 0034). The backend links two matches;
 * the mock keeps only this one, since no screen may name the other. `vouched` lists the teams of
 * this match with a player who vouched, and `otherVouched` says whether the other match was
 * vouched for. The hold ends once both teams and the other match have vouched.
 */
export type MockHold = { vouched: ('A' | 'B')[]; otherVouched: boolean };

export type MockToken = { key: string; kind: 'verify_email' | 'reset_password'; email: string };

/** A message the backend would have emailed. Read it with `store.state.outbox`. */
export type MockMail = {
	kind:
		| 'verify_email'
		| 'reset_password'
		| 'account_exists'
		| 'data_export'
		| 'email_changed'
		| 'organizer_invite';
	to: string;
	/** The key in the link, when the mail has one. */
	key: string | null;
};

/**
 * The sign-up details the backend holds in the session for `create_my_player`. `email` is the
 * account they belong to, or null when the address was already taken (bound to no account).
 * Text is stored cleaned, as the sign-up form cleans it.
 */
export type SignupHold = {
	email: string | null;
	birthYear: number;
	birthMonth: number;
	genderDivision: string;
	firstName: string;
	lastName: string;
	city: string;
	region: string;
};

export type SignupDetails = Omit<SignupHold, 'email'>;

/**
 * The backend's `SignupHold` row: the details and the `passwordStamp` of the password set at
 * sign-up. Verifying makes the player only while the account's stamp still matches.
 */
export type StoredSignupDetails = SignupDetails & { passwordStamp: number; createdAt: string };

/** The create body's fields that replace stored details (backend `_PROFILE_FIELDS`). */
const PROFILE_FIELDS = [
	'first_name',
	'last_name',
	'birth_year',
	'birth_month',
	'gender_division',
	'city',
	'region'
] as const;

/** The backend's `SIGNUP_DETAILS_NOT_FOUND_MESSAGE`. */
export const SIGNUP_DETAILS_NOT_FOUND = 'No signup details are waiting for this account.';

/**
 * An open invite to act for an organizer. `invitedBy` is the sender's account key. The backend
 * keeps only the key's hash; the mock keeps the key, as `tokens` does.
 */
export type MockOrganizerInvite = {
	organizer: string;
	email: string;
	role: MemberRole;
	key: string;
	invitedBy: string;
	expiresAt: string;
};

export type MockState = {
	accounts: MockAccount[];
	players: MockPlayer[];
	matches: MockMatch[];
	/** Current ratings by player code. A player left out has none yet. */
	ratings: Record<string, RatingsByFormat>;
	/** The signed-in account (or the one at the code step), and when it signed in. */
	session: MockSession | null;
	/** A sign-up or login waiting on email verification, in this browser session. */
	pendingEmail: string | null;
	/** The WebAuthn challenge this browser session was last given. It works once. */
	webauthnChallenge?: { purpose: WebauthnPurpose; challenge: string } | null;
	/** The backend's session flag after an under-13 sign-up: later sign-ups are refused too. */
	signupRefused?: boolean;
	/** Sign-up details held for the create. Older snapshots have no such field. */
	signupHold?: SignupHold | null;
	tokens: MockToken[];
	outbox: MockMail[];
	csrfToken: string;
	counter: number;
	events: MockEvent[];
	/** Counts the Events created, for their made-up codes (`E-MOCK-0001` and on). */
	eventCounter: number;
	/**
	 * Data exports waiting to be downloaded: the account's email and its key. One per account,
	 * since a new request replaces the earlier one. Older snapshots have none.
	 */
	dataExports?: { email: string; key: string }[];
	/** Data export requests each account made, by email. Older snapshots have none. */
	dataExportRequests?: Record<string, number>;
	/** Each account's sessions on other devices. Older snapshots have none. */
	otherSessions?: MockOtherSession[];
	/** In-app notifications of every account, newest last. Older snapshots have none. */
	notifications?: MockNotification[];
	/** Counts the notifications made after the seed, for their handles. */
	notificationCounter?: number;
	/** When `account/email` calls were made, as epoch seconds, for its limit. Older snapshots have none. */
	emailCalls?: number[];
	/** Reports of organizers to OPEN Moderators, all open. Older snapshots have none. */
	organizerReports?: MockOrganizerReport[];
	/** Organizer report requests each account made, by email. Older snapshots have none. */
	organizerReportRequests?: Record<string, number>;
	/** Reports of players' pictures to OPEN Moderators, all open. Older snapshots have none. */
	pictureReports?: MockPictureReport[];
	/** Picture report requests each account made, by email. Older snapshots have none. */
	pictureReportRequests?: Record<string, number>;
	/** Picture upload requests each account made, by email. Older snapshots have none. */
	pictureUploadRequests?: Record<string, number>;
	/**
	 * Failed logins in the last hour, as epoch seconds, by lowercased address, as allauth's
	 * `login_failed` limit counts them. Older snapshots have none.
	 */
	loginFailures?: Record<string, number[]>;
	/** Uploaded CSV results files. Older snapshots have none. */
	resultsFiles?: MockResultsFile[];
	/** Counts the results files and the matches they recorded, for their made-up codes. */
	resultsCounter?: number;
	/** Counts the organizers created here (`create_organizer`), for their made-up codes. */
	organizerCounter?: number;
	/** Open verification requests by organizer code. Built from the fixtures on first use. */
	verificationRequests?: Record<string, MockVerificationRequest>;
	/** The current agreement versions, once one moved. Left out: `AGREEMENT_VERSIONS`. */
	agreementVersions?: Record<AgreementName, number>;
	/** Link requests an account has opened, by handle. Older snapshots have none. */
	linkRequests?: Record<string, MockLinkRequest>;
	/** The apps each account linked, oldest first. Older snapshots have none. */
	linkedApps?: FixtureLinkedApp[];
	/** The platforms each organizer let act for it. Built from the fixtures on first use. */
	applicationGrants?: FixtureApplicationGrant[];
	/** Invites to act for an organizer, not yet used. Older snapshots have none. */
	organizerInvites?: MockOrganizerInvite[];
	/** Invite requests each account made, by email. Older snapshots have none. */
	organizerInviteRequests?: Record<string, number>;
};

/** Whose a link request is, until when (epoch seconds), and whether it was answered. */
type MockLinkRequest = { email: string; expiresAt: number; used: boolean };

/** A pending link request lives 10 minutes (`apps/partners/linking.py`). */
const LINK_REQUEST_SECONDS = 600;

/** `LinkNotAllowed` in `apps/partners/linking.py`: its two fixed texts. */
const LINK_NO_PLAYER =
	'Create your OPEN player profile before you link an account to a partner app.';
const LINK_NOT_SHAREABLE = 'This OPEN player profile cannot be linked to a partner app.';

/** An app's scopes as the data export has them: sorted, in one string. */
const exportScope = (app: LinkedAppOut): string =>
	app.scopes
		.map(({ scope }) => scope)
		.sort()
		.join(' ');

/** A change of an organizer's platforms, or why not: a 404, a 422 or a 409. */
export type PlatformGrantResult =
	| { ok: true; row: OrganizerApplicationOut }
	| { ok: false; kind: 'not_found' | 'unknown' | 'already_granted' };

/** A rename, an invite or a change of a member, or why not (`apps/clubs/self_service.py`). */
export type OrganizerRenameResult =
	{ ok: true; membership: FixtureMembership } | { ok: false; kind: 'not_found' | 'name_locked' };
export type OrganizerInviteResult =
	{ ok: true } | { ok: false; kind: 'not_found' | 'open_invites_limit' };
export type OrganizerMemberResult =
	| { ok: true; row: OrganizerMemberOut }
	| { ok: false; kind: 'not_found' | 'last_admin' | 'admin_account_refused' };
export type OrganizerInviteAcceptResult =
	{ ok: true; membership: FixtureMembership } | { ok: false; kind: 'not_found' | 'already_member' };

/** An answer to a link request: the address to open, a 404, or a 403 with its text. */
export type LinkAnswer =
	| { ok: true; redirectTo: string }
	| { ok: false; kind: 'not_found' }
	| { ok: false; kind: 'not_allowed'; message: string };

/** The agreements in the order `get_agreements` lists them, Terms first, with their fields. */
const AGREEMENT_FIELDS: readonly { agreement: AgreementName; field: string; message: string }[] = [
	{
		agreement: 'terms_of_service',
		field: 'accepted_terms',
		message: 'Accept the Terms of Service.'
	},
	{
		agreement: 'privacy_policy',
		field: 'accepted_privacy',
		message: 'Accept the Privacy Policy.'
	}
];

/** `accept_agreements`: the list after recording, or one issue per refused field (422). */
export type AcceptAgreementsResult =
	{ ok: true; agreements: AgreementStatusOut[] } | { ok: false; issues: FieldIssue[] };

const CSRF_TOKEN = 'mock-csrf-token-0123456789abcdefghijklmnopqrstuvwxyz-ABCDEFGHIJKL';

/** Passwords everyone knows are bad. A short stand-in for Django's list of common passwords. */
const COMMON_PASSWORDS = new Set([
	'password',
	'password1',
	'12345678',
	'123456789',
	'qwertyuiop',
	'iloveyou1',
	'letmein123'
]);

/**
 * Made-up stand-ins for passwords found in a data breach (the backend asks a breach list). Each
 * is at least 8 characters, not numeric and not on the common list, so this rule is the only one
 * that refuses it. The check is exact, as a breach list's is.
 */
export const BREACHED_PASSWORDS: readonly string[] = [
	'sunflower-garden-88',
	'kitchen-table-2019',
	'bluebird-morning-7'
];

/** The backend's breached password error (`apps/accounts/breached.py`). */
const PASSWORD_BREACHED: PasswordError = {
	code: 'password_breached',
	message:
		'This password has appeared in a data breach, so it is not safe to use. Choose a different password.'
};

/** allauth's `login_failed` limits for one address (backend `ACCOUNT_RATE_LIMITS`). */
const LOGIN_FAILED_LIMITS: readonly { count: number; seconds: number }[] = [
	{ count: 5, seconds: 5 * 60 },
	{ count: 20, seconds: 60 * 60 }
];

export type FieldIssue = {
	field: string;
	code: string;
	message: string;
	/** Only on a duplicate match item: the earlier match's code. */
	existing_code?: string;
};

export type PasswordError = { code: string; message: string };

/**
 * Django's password validators, as configured by the backend (`AUTH_PASSWORD_VALIDATORS`), then
 * the backend's breached password check last.
 */
export function passwordErrors(password: string, email: string): PasswordError[] {
	const errors: PasswordError[] = [];
	const local = email.split('@')[0]?.toLowerCase() ?? '';
	if (local.length >= 3 && password.toLowerCase().includes(local)) {
		errors.push({
			code: 'password_too_similar',
			message: 'The password is too similar to the email address.'
		});
	}
	if (password.length < 8) {
		errors.push({
			code: 'password_too_short',
			message: 'This password is too short. It must contain at least 8 characters.'
		});
	}
	if (COMMON_PASSWORDS.has(password.toLowerCase())) {
		errors.push({ code: 'password_too_common', message: 'This password is too common.' });
	}
	if (/^\d+$/.test(password)) {
		errors.push({
			code: 'password_entirely_numeric',
			message: 'This password is entirely numeric.'
		});
	}
	// The backend runs the breach check last, after the four standard rules.
	if (BREACHED_PASSWORDS.includes(password)) errors.push(PASSWORD_BREACHED);
	return errors;
}

/** A made-up ranking player as the store holds them: an adult showing their full name. */
function rankingPlayer(p: FixtureRankingPlayer): MockPlayer {
	const [firstName, ...rest] = p.displayName.split(' ');
	return {
		code: p.code,
		displayName: p.displayName,
		accountEmail: p.accountEmail,
		firstName,
		lastName: rest.join(' '),
		birthYear: p.birthYear,
		birthMonth: p.birthMonth,
		genderDivision: '',
		city: p.city,
		region: p.region,
		privacy: { ...RANKING_PRIVACY }
	};
}

/** Each ranking player's account: active, so they are listed. */
const RANKING_ACCOUNTS: FixtureAccount[] = RANKING_PLAYERS.map((p) => ({
	email: p.accountEmail,
	password: MOCK_PASSWORD,
	verified: true,
	active: true
}));

function seed(): MockState {
	const byKey = new Map([...PLAYERS, ...MANY_MATCHES_PLAYERS].map((p) => [p.key, p.code]));
	const code = (key: PlayerKey): string => byKey.get(key) as string;
	const ratings: Record<string, RatingsByFormat> = {};
	for (const [key, value] of Object.entries(RATINGS)) {
		ratings[code(key as PlayerKey)] = structuredClone(value);
	}
	for (const player of RANKING_PLAYERS) ratings[player.code] = rankingRatings(player);
	// Fixtures list newest first. `seq` counts up, so the oldest gets the lowest.
	const total = MATCHES.length;
	return {
		accounts: [...ACCOUNTS, ...RANKING_ACCOUNTS].map(
			({ twoFactor, organizers, accepted, signupDetails, ...a }) => ({
				...a,
				...(organizers ? { organizers: structuredClone(organizers) } : {}),
				...(accepted ? { accepted: { ...accepted } } : {}),
				// Stored under an older password (stamp 0, which no password set here gets), so
				// they wait for the player to confirm them.
				...(signupDetails
					? {
							signupDetails: {
								...signupDetails,
								passwordStamp: 0,
								createdAt: '2026-11-20T12:00:00Z'
							}
						}
					: {}),
				...(twoFactor
					? {
							totp: {
								secret: MOCK_TOTP_SECRET,
								createdAt: Date.parse('2026-10-01T12:00:00Z') / 1000
							},
							recoveryCodes: {
								codes: [...MOCK_RECOVERY_CODES],
								used: [],
								createdAt: Date.parse('2026-10-01T12:00:00Z') / 1000,
								viewed: false
							}
						}
					: {})
			})
		),
		players: [
			...[
				...PLAYERS,
				MINOR_PLAYER,
				NO_BIRTH_DATE_PLAYER,
				...MEMBER_PLAYERS,
				...MANY_MATCHES_PLAYERS
			].map((p) => ({
				code: p.code,
				displayName: p.displayName,
				accountEmail: p.accountEmail,
				firstName: p.firstName,
				lastName: p.lastName,
				birthYear: p.birthYear,
				birthMonth: p.birthMonth,
				genderDivision: p.genderDivision,
				city: p.city,
				region: p.region,
				privacy: { ...p.privacy },
				...(p.picture === undefined ? {} : { picture: { version: p.picture } })
			})),
			...RANKING_PLAYERS.map(rankingPlayer)
		],
		matches: MATCHES.map((m, index) => ({
			code: buildCode('match', m.random),
			status: m.status,
			format: m.format,
			playedOn: m.playedOn,
			bestOf: m.games.length === 1 ? 1 : 3,
			scoringType: m.scoringType,
			gameTarget: m.gameTarget,
			teamA: m.teamA.map(code),
			teamB: m.teamB.map(code),
			games: m.games.map(([a, b]) => ({ a, b })),
			submittedBy:
				[...PLAYERS, ...MANY_MATCHES_PLAYERS].find((p) => p.key === m.submittedBy)?.accountEmail ??
				null,
			seq: total - index,
			createdAt: `${m.playedOn}T18:00:00Z`,
			decisions: m.decisions.map((d) => ({ player: code(d.player), decision: d.decision })),
			...(m.disputedFrom ? { disputedFrom: m.disputedFrom } : {}),
			...(m.hold
				? { hold: { vouched: [...m.hold.vouched], otherVouched: m.hold.otherVouched } }
				: {}),
			...matchPlace(m.event, m.club),
			...(m.sentByApp === undefined ? {} : { sentByApp: { name: m.sentByApp } }),
			...(m.ratingDelta === undefined ? {} : { ratingDelta: m.ratingDelta })
		})),
		ratings,
		session: null,
		pendingEmail: null,
		tokens: [
			{ key: MOCK_KEYS.verifyEmail, kind: 'verify_email', email: UNVERIFIED_EMAIL },
			{ key: MOCK_KEYS.resetPassword, kind: 'reset_password', email: VERIFIED_EMAIL }
		],
		outbox: [],
		csrfToken: CSRF_TOKEN,
		counter: 0,
		// Fixtures list newest first, so the oldest gets the lowest `seq`.
		events: EVENTS.map((e, index) => ({ ...e, seq: EVENTS.length - index })),
		eventCounter: 0,
		otherSessions: OTHER_SESSIONS.map(({ ageSeconds, ...rest }) => ({
			...rest,
			createdAt: Math.floor(now() - ageSeconds)
		})),
		linkedApps: structuredClone([...LINKED_APPS]),
		organizerInvites: [
			{
				organizer: BRACKENMOOR,
				email: VERIFIED_EMAIL,
				role: 'match_manager',
				key: MOCK_KEYS.organizerInvite,
				invitedBy: CAPTAIN_EMAIL,
				expiresAt: new Date(Date.now() + ORGANIZER_INVITE_DAYS * 24 * HOUR_MS).toISOString()
			}
		],
		// Fixtures list newest first; the state keeps them oldest first, as new ones are pushed.
		notifications: NOTIFICATIONS.map(({ ageSeconds, read, match, ...rest }) => {
			const createdAt = Math.floor(now() - ageSeconds);
			return {
				...rest,
				match: match === null ? null : buildCode('match', match),
				createdAt,
				readAt: read ? createdAt + 60 : null
			};
		}).reverse()
	};
}

/**
 * What the backend does to a rating's `matches_played` and `last_played` (ADR 0073): the player
 * sees both on every format, and another viewer only on singles and doubles. On a doubles
 * category (mixed, men's, women's) both are null for them.
 */
function hideDoublesCategoryStats(ratings: RatingsByFormat, own: boolean): RatingsByFormat {
	if (own) return ratings;
	for (const format of ['mixed_doubles', 'doubles_men', 'doubles_women'] as const) {
		const rating = ratings[format];
		if (rating) {
			rating.matches_played = null;
			rating.last_played = null;
		}
	}
	return ratings;
}

function counterCode(counter: number, width: number, lead: string): string {
	let rest = counter;
	let tail = '';
	for (let i = 0; i < width - lead.length; i++) {
		tail = ALPHABET[rest % ALPHABET.length] + tail;
		rest = Math.floor(rest / ALPHABET.length);
	}
	return lead + tail;
}

export type SubmitResult =
	| { ok: true; match: MockMatch }
	| { ok: false; kind: 'forbidden' }
	| { ok: false; kind: 'validation'; issues: FieldIssue[] }
	| { ok: false; kind: 'duplicate'; existing: string };

export type CorrectResult =
	| { ok: true; match: MockMatch }
	| { ok: false; kind: 'not_found' }
	| { ok: false; kind: 'conflict' }
	| { ok: false; kind: 'validation'; issues: FieldIssue[] }
	| { ok: false; kind: 'duplicate'; existing: string };

/** Why `organizer_change_refusal` refuses a change of an Event's matches. */
export type OrganizerRefusal = 'not_found' | 'organizer_trial' | 'change_window_closed';

/**
 * An organizer's change of an Event's match. `created` is false when an add confirmed a pending
 * match it repeats. `existing` is null when the account may not know the other match.
 */
export type OrganizerChangeResult =
	| { ok: true; match: MockMatch; created: boolean }
	| { ok: false; kind: 'reauthenticate' | 'conflict' | OrganizerRefusal }
	| { ok: false; kind: 'validation'; issues: FieldIssue[] }
	| { ok: false; kind: 'duplicate'; existing: string | null };

/** How many days after an Event ends its organizer may change its matches. */
const ORGANIZER_CHANGE_WINDOW_DAYS = 30;

export type ChangeResult =
	{ ok: true; match: MockMatch } | { ok: false; kind: 'not_found' | 'conflict' };

export type ListResult =
	{ ok: true; items: MockMatch[]; count: number } | { ok: false; kind: 'not_found' };

export type LoginResult = 'ok' | 'mismatch' | 'unverified' | 'mfa' | 'locked';

function clubOut(code: string): MatchClubOut {
	const club = CLUBS.find((c) => c.code === code);
	if (!club) throw new Error(`fixture club ${code} is missing`);
	return { code: club.code, name: club.name };
}

/**
 * A fixture match's Event and Club, as `MatchOut` sends them. An Event brings its own Club, and
 * only its organizer's code: never the organizer's name.
 */
function matchPlace(
	eventCode: string | undefined,
	clubCode: string | undefined
): { event?: MatchEventOut; club?: MatchClubOut } {
	if (eventCode) {
		const event = EVENTS.find((e) => e.code === eventCode);
		if (!event) throw new Error(`fixture event ${eventCode} is missing`);
		return eventPlace(event);
	}
	return clubCode ? { club: clubOut(clubCode) } : {};
}

/** The Event a match is recorded under, and the Club that comes with it. */
function eventPlace(event: FixtureEvent): { event: MatchEventOut; club?: MatchClubOut } {
	return {
		event: { code: event.code, name: event.name, organizer: event.organizer },
		...(event.club ? { club: clubOut(event.club) } : {})
	};
}

/** Results of the Event operations. `forbidden` is the create's 403; change and delete use 404. */
export type EventResult =
	| { ok: true; event: MockEvent }
	| { ok: false; kind: 'forbidden' | 'not_found' | 'conflict' }
	| { ok: false; kind: 'validation'; issues: FieldIssue[] };

/** An OPEN code compared as the backend compares it: any case, with or without hyphens. */
const looseCode = (code: string): string => code.toUpperCase().replaceAll('-', '');

/** Django's `full_clean` of an Event, after the name is stripped: name, dates and club grant. */
function eventCleanIssues(event: MockEvent): FieldIssue[] {
	const issues: FieldIssue[] = [];
	if (event.name === '') {
		issues.push({ field: 'body.name', code: 'blank', message: 'This field cannot be blank.' });
	} else if (event.name.length > 200) {
		issues.push({
			field: 'body.name',
			code: 'max_length',
			message: 'Ensure this value has at most 200 characters.'
		});
	}
	if (event.endDate < event.startDate) {
		issues.push({
			field: 'body.end_date',
			code: 'invalid',
			message: 'The end date cannot be before the start date.'
		});
	}
	const organizer = ORGANIZERS.find((o) => o.code === event.organizer);
	if (event.club && !organizer?.clubGrants.some((g) => g.club === event.club)) {
		issues.push({
			field: 'body.club',
			code: 'invalid',
			message: 'This club has not allowed the organizer to name it.'
		});
	}
	return issues;
}

/** A management view's check before it reads any input (backend `_GuardsMFAChanges`). */
export type MfaGuard =
	| { ok: true; account: MockAccount }
	| { ok: false; kind: 'unauthenticated' }
	| { ok: false; kind: 'reauthenticate'; flows: ('reauthenticate' | 'mfa_reauthenticate')[] };

export type CreatePlayerResult =
	/** `created` is false when the account had its player already (a 200). */
	| { ok: true; player: MockPlayer; created: boolean }
	| { ok: false; kind: 'unverified' }
	| { ok: false; kind: 'validation'; issues: FieldIssue[] };

/**
 * `create_player`: every setting signed_in for an adult, private for a player aged 13 to 17.
 * The full name only when the name format is not locked (`isNameFormatLocked`), else "First L.".
 */
function startingPrivacy(minor: boolean, nameLocked: boolean): PrivacyOut {
	const visibility = minor ? 'private' : 'signed_in';
	return {
		name_format: nameLocked ? 'first_last_initial' : 'full',
		city_region_visibility: visibility,
		stats_visibility: visibility,
		home_club_visibility: visibility,
		gender_division_visibility: visibility,
		age_group_visibility: visibility,
		search_visibility: visibility,
		ranking_visibility: visibility,
		area_ranking_visibility: visibility,
		picture_visibility: visibility
	};
}

/** A saved player in this version's shape. */
function isMockPlayer(value: unknown): boolean {
	if (typeof value !== 'object' || value === null) return false;
	const player = value as Record<string, unknown>;
	return (
		typeof player.code === 'string' &&
		typeof player.displayName === 'string' &&
		typeof player.firstName === 'string' &&
		typeof player.lastName === 'string' &&
		(player.birthYear === null || typeof player.birthYear === 'number') &&
		(player.birthMonth === null || typeof player.birthMonth === 'number') &&
		typeof player.genderDivision === 'string' &&
		typeof player.city === 'string' &&
		typeof player.region === 'string' &&
		typeof player.privacy === 'object' &&
		player.privacy !== null &&
		// A snapshot from before backend ADR 0097 still has the retired settings: drop it.
		!('rating_visibility' in player.privacy) &&
		'gender_division_visibility' in player.privacy &&
		'name_format' in player.privacy &&
		'search_visibility' in player.privacy &&
		// A snapshot from before backend 46164794 has no picture setting: drop it.
		'picture_visibility' in player.privacy &&
		!('homeClub' in player)
	);
}

/** Stored sign-up details in this version's shape. */
function isStoredSignupDetails(value: unknown): boolean {
	if (!isSignupHold({ ...(value as object), email: null })) return false;
	const stored = value as Record<string, unknown>;
	return typeof stored.passwordStamp === 'number' && typeof stored.createdAt === 'string';
}

/** A saved hold in this version's shape. */
function isSignupHold(value: unknown): boolean {
	if (typeof value !== 'object' || value === null) return false;
	const hold = value as Record<string, unknown>;
	const texts = ['genderDivision', 'firstName', 'lastName', 'city', 'region'];
	return (
		(hold.email === null || typeof hold.email === 'string') &&
		typeof hold.birthYear === 'number' &&
		typeof hold.birthMonth === 'number' &&
		texts.every((key) => typeof hold[key] === 'string')
	);
}

/** A record of failed login times (numbers) by address, as `MockState.loginFailures` holds. */
function isLoginFailures(value: unknown): value is Record<string, number[]> {
	if (typeof value !== 'object' || value === null || Array.isArray(value)) return false;
	return Object.values(value).every(
		(times) => Array.isArray(times) && times.every((t) => typeof t === 'number')
	);
}

/**
 * The backend's `another_signed_in_account`: an active account with no player, no match and no
 * organizer, whom a preview answers as. It is never in the state, and its name is no address, so no
 * account and no player can have it.
 */
const STAND_IN: MockAccount = {
	email: 'view_as=signed_in',
	password: '',
	verified: true,
	active: true
};

export type MockStore = ReturnType<typeof createMockStore>;

export function createMockStore() {
	let state = seed();

	// Accounts and the session

	const accountByEmail = (email: string): MockAccount | undefined =>
		email === STAND_IN.email ? STAND_IN : state.accounts.find((a) => a.email === email);

	const playerByCode = (code: string): MockPlayer | undefined =>
		state.players.find((p) => p.code === code);

	const playerOfAccount = (email: string): MockPlayer | undefined =>
		state.players.find((p) => p.accountEmail === email);

	/** The picture's URLs, as `PlayerPictureOut` gives them, or null when there is none. */
	function pictureOut(player: MockPlayer): Schemas['PlayerPictureOut'] | null {
		if (!player.picture) return null;
		const base = `/api/v1/players/${player.code}/picture/${player.picture.version}`;
		return { small: `${base}/128`, large: `${base}/512` };
	}

	/**
	 * Whether the viewer sees the player's picture: the player always sees their own, and another
	 * active viewer sees it while `picture_visibility` is `signed_in`. An inactive player's
	 * picture shows to no one else. There must be a picture.
	 */
	function pictureShownTo(player: MockPlayer, viewer: MockAccount | undefined): boolean {
		if (!player.picture || viewer?.active !== true) return false;
		if (viewer.email === player.accountEmail) return true;
		const owner = player.accountEmail ? accountByEmail(player.accountEmail) : undefined;
		return owner?.active === true && player.privacy.picture_visibility === 'signed_in';
	}

	/**
	 * `picture_upload_allowed`: false while the player is 13 to 17, and while their birth year and
	 * month are not known (not whole numbers, a month outside 1 to 12, or a year before 1900).
	 * The mock has no moderator block and pictures are always on.
	 */
	function pictureUploadAllowed(player: MockPlayer): boolean {
		const { birthYear: year, birthMonth: month } = player;
		const known =
			year !== null &&
			month !== null &&
			Number.isInteger(year) &&
			Number.isInteger(month) &&
			month >= 1 &&
			month <= 12 &&
			year >= 1900;
		return known && !isMinor(year, month);
	}

	/**
	 * A link request that is this account's, open and unanswered. The first account that asks for
	 * one gets it, since the mock has no authorize step to make it for someone.
	 */
	function pendingLink(
		handle: string,
		email: string
	): { request: FixtureLinkRequest; row: MockLinkRequest } | undefined {
		const request = LINK_REQUESTS.find((r) => r.handle === handle);
		if (!request || request.ended) return undefined;
		const rows = (state.linkRequests ??= {});
		const row = (rows[handle] ??= { email, expiresAt: now() + LINK_REQUEST_SECONDS, used: false });
		return row.email === email && !row.used && row.expiresAt > now() ? { request, row } : undefined;
	}

	/**
	 * `shared_with_partners` (backend `apps/players/sharing.py`): an active account and a stored
	 * birth date of 13 or more. A player aged 13 to 17 is shared like an adult.
	 */
	function sharedWithPartners({ birthYear, birthMonth }: MockPlayer, email: string): boolean {
		if (accountByEmail(email)?.active !== true || birthYear === null || birthMonth === null) {
			return false;
		}
		return isOldEnough(birthYear, birthMonth);
	}

	/** The redirect URI with an answer's query, as the backend builds it. */
	function linkRedirect(request: FixtureLinkRequest, answer: Record<string, string>): string {
		const query = new URLSearchParams({
			...answer,
			state: 'made-up-state',
			iss: 'https://app.example'
		});
		return `${request.redirectUri}?${query}`;
	}

	/** Count a request of the account and say whether it is over `limit` for the day. */
	function overDailyLimit(counts: Record<string, number>, email: string, limit: number): boolean {
		counts[email] = (counts[email] ?? 0) + 1;
		return counts[email] > limit;
	}

	function nextCounter(): number {
		state.counter += 1;
		return state.counter;
	}

	/**
	 * Remove the details kept for an account: its stored row and the session hold bound to it
	 * (backend `_take_hold`). A hold bound to another account, or to none, stays.
	 */
	function dropSignupDetails(account: MockAccount): void {
		delete account.signupDetails;
		if (state.signupHold?.email === account.email) state.signupHold = null;
	}

	/**
	 * `create_player` from checked names and values: the age first, then the name issues, then
	 * the model's checks. The new player is added on success. `age` says the age was refused.
	 */
	function makePlayer(
		email: string,
		first: string,
		last: string,
		values: ProfileValues,
		nameIssues: FieldIssue[] = []
	): { ok: true; player: MockPlayer } | { ok: false; age: boolean; issues: FieldIssue[] } {
		const year = values.birth_year as number;
		const month = values.birth_month as number;
		// Django's full_clean runs the age rule even when a field fails, and the view checks
		// the age refusal before it reports field errors. A month out of range has no age.
		const datable = month >= 1 && month <= 12;
		if (datable && (isFutureMonth(year, month) || !isOldEnough(year, month))) {
			return { ok: false, age: true, issues: [AGE_REFUSAL] };
		}
		if (nameIssues.length > 0) return { ok: false, age: false, issues: nameIssues };
		const minor = datable && isMinor(year, month);
		const privacy = startingPrivacy(minor, isNameFormatLocked(year, month));
		// `create_player` builds the display name from the names.
		values.display_name = displayNameFor(first, last, privacy.name_format);
		const { issues, clean } = profileIssues(values);
		if (issues.length > 0) return { ok: false, age: false, issues };
		const player: MockPlayer = {
			code: buildCode('player', counterCode(nextCounter(), 7, 'NEW')),
			displayName: clean.display_name as string,
			accountEmail: email,
			firstName: first,
			lastName: last,
			birthYear: year,
			birthMonth: month,
			genderDivision: clean.gender_division as string,
			city: clean.city ?? '',
			region: clean.region ?? '',
			privacy
		};
		state.players.push(player);
		return { ok: true, player };
	}

	/** Without the email or stamp, as the API shows them. */
	function detailsOf(stored: StoredSignupDetails): SignupDetails {
		return {
			birthYear: stored.birthYear,
			birthMonth: stored.birthMonth,
			genderDivision: stored.genderDivision,
			firstName: stored.firstName,
			lastName: stored.lastName,
			city: stored.city,
			region: stored.region
		};
	}

	const membershipOf = (
		account: MockAccount | undefined,
		organizer: string
	): FixtureMembership | undefined =>
		account?.organizers?.find((m) => looseCode(m.organizer) === looseCode(organizer));

	/** Is the account a new member of this organizer who still has no authority there? */
	const onHold = (account: MockAccount | undefined, organizer: string): boolean => {
		const until = account?.organizerHolds?.[organizer];
		return until !== undefined && Date.parse(until) > Date.now();
	};

	/** The backend's `_is_admin`: active, admin, with two-factor, and not on hold. */
	const actsAsAdmin = (account: MockAccount | undefined, organizer: string): boolean =>
		account?.active === true &&
		hasMfa(account) &&
		membershipOf(account, organizer)?.role === 'admin' &&
		!onHold(account, organizer);

	/** The account of the member whose player has this code, or undefined. */
	const memberByPlayer = (organizer: string, playerCode: string): MockAccount | undefined =>
		state.accounts.find(
			(account) =>
				membershipOf(account, organizer) !== undefined &&
				looseCode(playerOfAccount(account.email)?.code ?? '') === looseCode(playerCode)
		);

	const keepsAnAdmin = (organizer: string, leaving: MockAccount): boolean =>
		state.accounts.some((account) => account !== leaving && actsAsAdmin(account, organizer));

	const deleteSentInvites = (organizer: string, sender: string): void => {
		state.organizerInvites = (state.organizerInvites ?? []).filter(
			(invite) => invite.organizer !== organizer || invite.invitedBy !== sender
		);
	};

	const memberOut = (
		account: MockAccount,
		role: MemberRole,
		viewer: string
	): OrganizerMemberOut => {
		const player = playerOfAccount(account.email);
		return {
			player: player?.code ?? null,
			display_name: player && account.active ? player.displayName : null,
			role,
			you: account.email === viewer
		};
	};

	function sendMail(
		kind: Exclude<MockMail['kind'], 'data_export' | 'organizer_invite'>,
		to: string
	): string | null {
		let key: string | null = null;
		// The notice to the old address names no address and has no link, so it has no key.
		if (kind !== 'account_exists' && kind !== 'email_changed') {
			key = `mock-${kind === 'verify_email' ? 'verify' : 'reset'}-${nextCounter()}`;
			state.tokens.push({ key, kind, email: to });
		}
		state.outbox.push({ kind, to, key });
		return key;
	}

	const normalizePlayer = (raw: string): string | null => {
		const result = normalizeCode(raw, 'player');
		return result.ok ? result.value : null;
	};

	/** `_resolve_teams`: an issue for each code that belongs to no player, or to none it `allows`. */
	function unknownPlayers(
		body: Pick<MatchCreateIn, 'team_a' | 'team_b'>,
		allows: (code: string) => boolean = () => true
	): FieldIssue[] {
		return (['team_a', 'team_b'] as const).flatMap((team) =>
			body[team].flatMap((raw, index) => {
				const code = normalizePlayer(raw);
				if (code !== null && playerByCode(code) && allows(code)) return [];
				return [
					{
						field: `body.${team}.${index}`,
						code: 'unknown_player',
						message: 'No player has this OPEN Code.'
					}
				];
			})
		);
	}

	const isActivePlayer = (code: string): boolean => {
		const email = playerByCode(code)?.accountEmail;
		return email != null && accountByEmail(email)?.active === true;
	};

	/**
	 * The score rules on a body, with what it leaves out taken from `old`, then the Event's dates:
	 * a day outside them is an issue of its own unless the date has one already. `earliest` is the
	 * oldest date played allowed, or undefined for a date that is not checked for its age.
	 */
	function checkMatch(
		body: MatchCreateIn,
		earliest: string | undefined,
		old?: MockMatch,
		event?: MockEvent
	) {
		const checked = validateMatch(
			{
				format: body.format,
				playedOn: body.played_on,
				teamA: body.team_a,
				teamB: body.team_b,
				games: body.games.map((g) => ({ teamA: g.team_a, teamB: g.team_b })),
				bestOf: body.best_of,
				gameTarget: body.game_target ?? old?.gameTarget,
				scoringType: body.scoring_type ?? old?.scoringType,
				winBy: body.win_by ?? old?.winBy,
				// Null removes the cap. Left out keeps it.
				scoreCap: body.score_cap === undefined ? old?.scoreCap : body.score_cap
			},
			new Date(),
			earliest
		);
		const issues = checked.ok ? [] : checked.error.map(inBody);
		const outside = event && (body.played_on < event.startDate || body.played_on > event.endDate);
		if (outside && !issues.some((issue) => issue.field === 'body.played_on')) {
			issues.push({
				field: 'body.played_on',
				code: 'outside_event_dates',
				message: "The date played must fall within the event's dates."
			});
		}
		if (!checked.ok || issues.length > 0) return { ok: false as const, issues };
		const valid = checked.value;
		return {
			ok: true as const,
			fields: {
				format: valid.format,
				playedOn: valid.playedOn,
				bestOf: valid.bestOf,
				scoringType: valid.scoringType,
				gameTarget: valid.gameTarget,
				winBy: valid.winBy,
				scoreCap: valid.scoreCap,
				teamA: valid.teamA.map((c) => normalizePlayer(c) as string),
				teamB: valid.teamB.map((c) => normalizePlayer(c) as string),
				games: valid.games.map((g) => ({ a: g.teamA, b: g.teamB }))
			} satisfies Partial<MockMatch>
		};
	}

	/**
	 * `_earliest_correction_date`: a correction may always keep the match's date. A new date must
	 * have been in time when the first match of its chain was recorded.
	 */
	function earliestCorrection(old: MockMatch, playedOn: string): string | undefined {
		if (playedOn === old.playedOn) return undefined;
		let first = old;
		while (first.corrects) {
			const before = state.matches.find((m) => m.code === first.corrects);
			if (!before) break;
			first = before;
		}
		return earliestPlayedOn(new Date(first.createdAt));
	}

	type CheckedFields = Extract<ReturnType<typeof checkMatch>, { ok: true }>['fields'];

	/** The match, in any status but voided, that `fields` repeats exactly. */
	function repeatedMatch(fields: CheckedFields, except?: MockMatch): MockMatch | undefined {
		const wanted = fingerprint(fields.teamA, fields.teamB, fields.playedOn, fields.games);
		return state.matches.find(
			(m) =>
				m !== except &&
				m.status !== 'voided' &&
				fingerprint(m.teamA, m.teamB, m.playedOn, m.games) === wanted
		);
	}

	const nextSeq = () => Math.max(0, ...state.matches.map((m) => m.seq)) + 1;

	/** The old match's side of a correction: voided, and its dispute settled if it had one. */
	function voidStored(old: MockMatch): void {
		if (old.status === 'disputed') old.settledDispute = true;
		old.status = 'voided';
		endDisputedPeriod(old);
		delete old.hold;
	}

	/**
	 * When the organizer's own void of `match` was, if its players may dispute it
	 * (`organizer_voided_at`): no match corrects it.
	 */
	function disputableVoid(match: MockMatch): string | undefined {
		return state.matches.some((m) => m.corrects === match.code)
			? undefined
			: match.organizerVoidedAt;
	}

	const openVoidDisputes = (match: MockMatch): MockVoidDispute[] =>
		(match.voidDisputes ?? []).filter((d) => d.outcome === null);

	/** How the case ended for every player. A withdrawal ends only the player's own dispute. */
	const voidDisputeResult = (match: MockMatch): Schemas['VoidDisputeResult'] | null => {
		for (const { outcome } of match.voidDisputes ?? []) {
			if (outcome !== null && outcome !== 'withdrawn') return outcome;
		}
		return null;
	};

	/** One outcome closes every open dispute, and the match had a settled dispute from then on. */
	function closeVoidDisputes(match: MockMatch, outcome: Schemas['VoidDisputeResult']): void {
		for (const dispute of openVoidDisputes(match)) dispute.outcome = outcome;
		match.settledDispute = true;
	}

	/**
	 * `_void_dispute_out`: the dispute of the organizer's void as the viewer sees it. `own` is the
	 * viewer's player code when they played in the match. Null for any other void, and for a viewer
	 * who neither played nor may settle. It never says who disputed.
	 */
	function voidDisputeOut(
		match: MockMatch,
		own: string | undefined,
		settles: boolean
	): Schemas['VoidDisputeOut'] | null {
		if (match.status !== 'voided' || !match.organizerVoidedAt) return null;
		if (own === undefined && !settles) return null;
		const [oldest] = openVoidDisputes(match);
		const outcome = voidDisputeResult(match);
		const mine = match.voidDisputes?.find((d) => d.player === own);
		const until = utcDayAfter(match.organizerVoidedAt, VOID_DISPUTE_WINDOW_DAYS);
		const canDispute =
			own !== undefined && !mine && outcome === null && utcDayAfter(new Date(), 0) <= until;
		return {
			open: oldest !== undefined,
			ends_on: oldest ? utcDayAfter(oldest.openedAt, VOID_DISPUTE_EXPIRY_DAYS) : null,
			can_dispute_until: canDispute ? until : null,
			my_dispute: !mine
				? 'none'
				: mine.outcome === null
					? 'open'
					: mine.outcome === 'withdrawn'
						? 'withdrawn'
						: 'closed',
			outcome
		};
	}

	/** True when every Club the match names consented to the Event's organizer. */
	function clubConsented(match: MockMatch): boolean {
		if (!match.club) return true;
		const organizer = ORGANIZERS.find(
			(o) => looseCode(o.code) === looseCode(match.event?.organizer ?? '')
		);
		return organizer?.clubGrants.some((g) => g.club === match.club?.code) === true;
	}

	/** Every version of the match: the ones it corrects, and the ones that correct it. */
	function versionsOf(match: MockMatch): MockMatch[] {
		const versions = new Set<MockMatch>([match]);
		for (let grew = true; grew;) {
			grew = false;
			for (const m of state.matches) {
				if (versions.has(m)) continue;
				const linked = [...versions].some((v) => v.corrects === m.code || m.corrects === v.code);
				if (linked) {
					versions.add(m);
					grew = true;
				}
			}
		}
		return [...versions];
	}

	const playsInVersions = (email: string, match: MockMatch): boolean => {
		const own = playerOfAccount(email);
		return (
			own !== undefined &&
			versionsOf(match).some((v) => [...v.teamA, ...v.teamB].includes(own.code))
		);
	};

	/**
	 * The shared end of `correct_match` and `correct_disputed_match`, once the caller may correct
	 * `old`: every code must belong to a player (422), the teams must be the match's own two, in
	 * either order (404), the score rules (422) and the duplicate check (409). The old match is
	 * voided. A player's correction (`settled` false) is pending with `corrector`'s confirmation.
	 * An organizer's (`settled` true) is confirmed, with no player's decision, and keeps the old
	 * match's Event and Club. A scoring type or game target left out is the old match's.
	 */
	function replaceMatch(
		old: MockMatch,
		body: MatchCreateIn,
		email: string,
		corrector: string | null,
		settled: boolean
	): CorrectResult {
		const unknown = unknownPlayers(body);
		if (unknown.length > 0) return { ok: false, kind: 'validation', issues: unknown };

		const team = (codes: readonly string[]) =>
			codes
				.map(normalizePlayer)
				.filter((c): c is string => c !== null)
				.sort()
				.join(',');
		const stored = new Set([team(old.teamA), team(old.teamB)]);
		const sent = new Set([team(body.team_a), team(body.team_b)]);
		if (sent.size !== 2 || [...sent].some((t) => !stored.has(t))) {
			return { ok: false, kind: 'not_found' };
		}

		const checked = checkMatch(body, earliestCorrection(old, body.played_on), old);
		if (!checked.ok) return { ok: false, kind: 'validation', issues: checked.issues };

		// The old match is voided before the duplicate check, so a correction may repeat it.
		const duplicate = repeatedMatch(checked.fields, old);
		if (duplicate) return { ok: false, kind: 'duplicate', existing: duplicate.code };

		voidStored(old);
		const match: MockMatch = {
			...checked.fields,
			code: buildCode('match', counterCode(nextCounter(), 11, 'FXD')),
			status: settled ? 'confirmed' : 'pending',
			submittedBy: email,
			seq: nextSeq(),
			createdAt: new Date().toISOString(),
			decisions: corrector ? [{ player: corrector, decision: 'confirm' }] : [],
			corrects: old.code,
			// An organizer's correction keeps the disputed match's Event and Club.
			...(settled && old.event ? { event: { ...old.event } } : {}),
			...(settled && old.club ? { club: { ...old.club } } : {})
		};
		state.matches.push(match);
		return { ok: true, match };
	}

	return {
		get state() {
			return state;
		},

		/** Back to the seed: no session, no recorded matches, no mail. */
		reset(): void {
			state = seed();
		},

		snapshot(): string {
			return JSON.stringify(state);
		},

		restore(serialized: string): boolean {
			try {
				const parsed = JSON.parse(serialized) as MockState;
				const lists = [
					parsed.accounts,
					parsed.players,
					parsed.matches,
					parsed.tokens,
					parsed.outbox
				];
				const fresh = seed();
				if (!lists.every(Array.isArray) || typeof parsed.csrfToken !== 'string') return false;
				if (typeof parsed.ratings !== 'object' || parsed.ratings === null) return false;
				// Ratings saved in the older mocked shape (a `ratings` object per player, with
				// reliability 0 to 1) would show nothing: drop the snapshot.
				if (Object.values(parsed.ratings).some((entry) => 'ratings' in entry)) return false;
				// Ratings saved before matches played and last played would show neither: drop the snapshot.
				if (
					Object.values(parsed.ratings).some((byFormat) =>
						Object.values(byFormat).some((rating) => rating.matches_played === undefined)
					)
				) {
					return false;
				}
				// Players saved before the profile fields (a home club, no city) would show
				// undefined on the profile page: drop the snapshot.
				if (!parsed.players.every(isMockPlayer)) return false;
				// A hold of another shape would create a player with undefined fields.
				const hold = parsed.signupHold;
				if (hold !== undefined && hold !== null && !isSignupHold(hold)) return false;
				// So would stored details of another shape.
				if (
					parsed.accounts.some(
						(a) => a.signupDetails !== undefined && !isStoredSignupDetails(a.signupDetails)
					)
				) {
					return false;
				}
				// A session saved before two-factor has no stage: drop the snapshot.
				if (parsed.session !== null && typeof parsed.session?.stage === 'undefined') return false;
				// A snapshot from older fixtures would show stale data: drop it.
				if (parsed.matches.length < fresh.matches.length) return false;
				// One from before the ranking players were seeded would list no one on Rankings.
				if (parsed.players.length < fresh.players.length) return false;
				// One from before the held accounts were seeded would miss them.
				if (parsed.accounts.length < fresh.accounts.length) return false;
				if (!Array.isArray(parsed.events) || typeof parsed.eventCounter !== 'number') return false;
				// Failed logins of another shape would make every login throw: drop them only.
				if (parsed.loginFailures !== undefined && !isLoginFailures(parsed.loginFailures)) {
					delete parsed.loginFailures;
				}
				state = parsed;
				return true;
			} catch {
				return false;
			}
		},

		accountByEmail,
		playerByCode,
		playerOfAccount,

		/**
		 * The signed-in account, or undefined. An inactive account is never signed in, and neither
		 * is a login still waiting for its two-factor code.
		 */
		currentAccount(): MockAccount | undefined {
			const email = state.session?.stage === 'mfa' ? undefined : state.session?.email;
			const account = email ? accountByEmail(email) : undefined;
			return account?.active ? account : undefined;
		},

		/**
		 * `read_viewer` (`apps/players/preview.py`): the account a player read answers as, for a
		 * well-formed code. `email` itself without `view_as`. With `signed_in` and the account's own
		 * player's code, the stand-in, so the read's own rules build the preview. Any other code gets
		 * one fixed issue, decided before the code is looked up.
		 */
		readViewer(
			email: string,
			code: string,
			viewAs: string | null
		): { ok: true; email: string } | { ok: false; issues: FieldIssue[] } {
			const issues = viewAsIssues(viewAs);
			if (issues.length > 0) return { ok: false, issues };
			if (viewAs === null) return { ok: true, email };
			if (playerOfAccount(email)?.code !== code) {
				return {
					ok: false,
					issues: [
						{
							field: 'query.view_as',
							code: 'not_own_player',
							message: 'You can only preview your own player.'
						}
					]
				};
			}
			return { ok: true, email: STAND_IN.email };
		},

		/** The account of a login waiting for its two-factor code, or undefined. */
		pendingMfaAccount(): MockAccount | undefined {
			if (state.session?.stage !== 'mfa') return undefined;
			const account = accountByEmail(state.session.email);
			return account?.active ? account : undefined;
		},

		/** Did this session pass two-factor (a code at login or a code reauthentication)? */
		sessionPassedMfa(): boolean {
			return state.session?.mfaAt != null;
		},

		/** Did this session reauthenticate in the last 300 seconds? A login does not count. */
		recentlyReauthenticated(): boolean {
			const at = state.session?.reauthAt;
			return at != null && now() - at <= REAUTHENTICATION_SECONDS;
		},

		/**
		 * May this session add an email address? It needs a recent reauthentication, and for an
		 * account with two-factor the latest one must be a code or a passkey (backend ADR 0105).
		 */
		mayAddEmail(account: MockAccount): boolean {
			if (!this.recentlyReauthenticated()) return false;
			return !hasMfa(account) || state.session?.reauthMethod === 'mfa';
		},

		/**
		 * Is `code` the account's current code, or one of its unused recovery codes? A recovery
		 * code is used up here, so it works once.
		 */
		useMfaCode(account: MockAccount, code: string): 'totp' | 'recovery_codes' | null {
			if (!hasMfa(account)) return null;
			const trimmed = code.trim();
			if (account.totp && trimmed === MOCK_TOTP_CODE) return 'totp';
			const codes = account.recoveryCodes;
			if (codes && codes.codes.includes(trimmed) && !codes.used.includes(trimmed)) {
				codes.used.push(trimmed);
				return 'recovery_codes';
			}
			return null;
		},

		/** Finish a login at the code step. False for a wrong code, or no login waiting. */
		completeMfaLogin(code: string): boolean {
			const account = this.pendingMfaAccount();
			const session = state.session;
			if (!account || !session || !this.useMfaCode(account, code)) return false;
			session.stage = null;
			session.mfaAt = now();
			return true;
		},

		/** `auth/reauthenticate`: the password, again. */
		reauthenticate(password: string): boolean {
			const account = this.currentAccount();
			const session = state.session;
			if (!account || !session || account.password !== password) return false;
			session.reauthAt = now();
			session.reauthMethod = 'password';
			return true;
		},

		/** `auth/2fa/reauthenticate`: a code. It also passes two-factor for this session. */
		reauthenticateMfa(code: string): boolean {
			const account = this.currentAccount();
			const session = state.session;
			if (!account || !session || !this.useMfaCode(account, code)) return false;
			session.reauthAt = now();
			session.reauthMethod = 'mfa';
			session.mfaAt = now();
			return true;
		},

		/**
		 * The management views' order (backend `mfa_views.py`): signed in, then, for an account
		 * with two-factor (TOTP or a passkey), a session that passed two-factor (else only the code flow), then, when
		 * `recent` is set, a recent reauthentication (the password flow, and the code flow for an
		 * account with two-factor). Only then is any input read.
		 */
		guardMfaChange(recent: boolean): MfaGuard {
			const account = this.currentAccount();
			if (!account) return { ok: false, kind: 'unauthenticated' };
			if (hasMfa(account) && !this.sessionPassedMfa()) {
				return { ok: false, kind: 'reauthenticate', flows: ['mfa_reauthenticate'] };
			}
			if (recent && !this.recentlyReauthenticated()) {
				return {
					ok: false,
					kind: 'reauthenticate',
					flows: hasMfa(account) ? ['reauthenticate', 'mfa_reauthenticate'] : ['reauthenticate']
				};
			}
			return { ok: true, account };
		},

		/** Turn TOTP on with the current code. New recovery codes come with it. */
		activateTotp(account: MockAccount, code: string): 'ok' | 'incorrect' | 'conflict' {
			if (account.totp) return 'conflict';
			if (code.trim() !== MOCK_TOTP_CODE) return 'incorrect';
			account.totp = { secret: MOCK_TOTP_SECRET, createdAt: now() };
			account.recoveryCodes = this.newRecoveryCodes();
			// The enrolling session has passed the second factor it just set up.
			if (state.session) state.session.mfaAt = now();
			return 'ok';
		},

		/** Turn TOTP off. The recovery codes go with it, unless a passkey keeps them. */
		deactivateTotp(account: MockAccount): void {
			delete account.totp;
			if (!hasMfa(account)) delete account.recoveryCodes;
		},

		// Passkeys (backend `apps/accounts/passkeys.py`, ADR 0056). The mock checks no signature:
		// a credential passes when its id is one it stored, and its client data carries the
		// challenge it issued, the page's origin and the right type.

		/** A new one-time challenge for `purpose`, replacing any earlier one. */
		issueChallenge(purpose: WebauthnPurpose): string {
			const challenge = base64url(crypto.getRandomValues(new Uint8Array(32)));
			state.webauthnChallenge = { purpose, challenge };
			return challenge;
		},

		/**
		 * Check a credential's client data against the challenge issued for `purpose` and the
		 * page's `origin`. The challenge is used up either way, so it works once.
		 */
		checkCredential(purpose: WebauthnPurpose, credential: unknown, origin: string): string | null {
			const issued = state.webauthnChallenge;
			state.webauthnChallenge = null;
			const body =
				typeof credential === 'object' && credential !== null
					? (credential as Record<string, unknown>)
					: {};
			const response =
				typeof body.response === 'object' && body.response !== null
					? (body.response as Record<string, unknown>)
					: {};
			const client = base64urlJson(response.clientDataJSON) as Record<string, unknown> | undefined;
			const type = purpose === 'add' ? 'webauthn.create' : 'webauthn.get';
			const ok =
				issued?.purpose === purpose &&
				client?.challenge === issued.challenge &&
				client?.origin === origin &&
				client?.type === type &&
				typeof body.id === 'string' &&
				body.id !== '';
			return ok ? (body.id as string) : null;
		},

		/** The account and passkey holding this credential id, if any. */
		passkeyByCredential(
			credentialId: string
		): { account: MockAccount; passkey: MockPasskey } | null {
			for (const account of state.accounts) {
				const passkey = account.passkeys?.find((p) => p.credentialId === credentialId);
				if (passkey) return { account, passkey };
			}
			return null;
		},

		/**
		 * Add a passkey with a checked credential id. The first two-factor method makes recovery
		 * codes. The enrolling session has passed the second factor it just set up. Null when any
		 * account already holds the credential id.
		 */
		addPasskey(
			account: MockAccount,
			name: string,
			credentialId: string
		): { passkey: MockPasskey; recoveryCodesGenerated: boolean } | null {
			if (this.passkeyByCredential(credentialId)) return null;
			const passkey: MockPasskey = {
				id: `pk${nextCounter().toString(16).padStart(30, '0')}`,
				credentialId,
				name,
				createdAt: now(),
				lastUsedAt: null
			};
			account.passkeys = [...(account.passkeys ?? []), passkey];
			const recoveryCodesGenerated = !account.recoveryCodes;
			if (recoveryCodesGenerated) account.recoveryCodes = this.newRecoveryCodes();
			if (state.session) state.session.mfaAt = now();
			return { passkey, recoveryCodesGenerated };
		},

		/**
		 * Remove passkeys by their ids. `unknown` for an id not on the account's list (nothing
		 * changes), `last_mfa_admin` when it would leave the last admin with two-factor of an
		 * organizer without any method (backend `_check_method_removal`). The recovery codes go
		 * with the last method.
		 */
		removePasskeys(account: MockAccount, ids: string[]): 'ok' | 'unknown' | 'last_mfa_admin' {
			const own = account.passkeys ?? [];
			if (ids.some((id) => !own.some((p) => p.id === id))) return 'unknown';
			const left = own.filter((p) => !ids.includes(p.id));
			if (!account.totp && left.length === 0 && this.lastMfaAdmin(account)) {
				return 'last_mfa_admin';
			}
			account.passkeys = left;
			if (!hasMfa(account)) delete account.recoveryCodes;
			return 'ok';
		},

		/** Is the account an admin of an organizer with no other active admin with two-factor? */
		lastMfaAdmin(account: MockAccount): boolean {
			const admins = (account.organizers ?? []).filter((m) => m.role === 'admin');
			return admins.some(
				(mine) =>
					!state.accounts.some(
						(other) =>
							other !== account &&
							other.active &&
							hasMfa(other) &&
							(other.organizers ?? []).some(
								(m) => m.role === 'admin' && looseCode(m.organizer) === looseCode(mine.organizer)
							)
					)
			);
		},

		/** A passkey login. `unverified` waits on the email link, as a password login does. */
		loginWithPasskey(credentialId: string): 'ok' | 'unknown' | 'unverified' {
			const found = this.passkeyByCredential(credentialId);
			if (!found || !found.account.active) return 'unknown';
			const { account, passkey } = found;
			if (!account.verified) {
				state.pendingEmail = account.email;
				sendMail('verify_email', account.email);
				return 'unverified';
			}
			passkey.lastUsedAt = now();
			state.pendingEmail = null;
			state.session = {
				email: account.email,
				at: now(),
				stage: null,
				mfaAt: now(),
				reauthAt: null,
				id: `mock-session-${nextCounter().toString(16).padStart(16, '0')}`
			};
			return 'ok';
		},

		/** Is this credential id one of the account's passkeys? Marks it used. */
		usePasskey(account: MockAccount, credentialId: string): boolean {
			const passkey = account.passkeys?.find((p) => p.credentialId === credentialId);
			if (!passkey) return false;
			passkey.lastUsedAt = now();
			return true;
		},

		/** Finish a login at the two-factor step with a passkey. */
		completeMfaWithPasskey(credentialId: string): boolean {
			const account = this.pendingMfaAccount();
			const session = state.session;
			if (!account || !session || !this.usePasskey(account, credentialId)) return false;
			session.stage = null;
			session.mfaAt = now();
			return true;
		},

		/** `auth/webauthn/reauthenticate`: it also passes two-factor for this session. */
		reauthenticateWithPasskey(credentialId: string): boolean {
			const account = this.currentAccount();
			const session = state.session;
			if (!account || !session || !this.usePasskey(account, credentialId)) return false;
			session.reauthAt = now();
			session.reauthMethod = 'mfa';
			session.mfaAt = now();
			return true;
		},

		/** Ten new made-up recovery codes, not yet shown. */
		newRecoveryCodes(): MockRecoveryCodes {
			const batch = nextCounter();
			const codes = Array.from(
				{ length: 10 },
				(_, i) => `r${String(batch).padStart(3, '0')}${String(i).padStart(4, '0')}`
			);
			return { codes, used: [], createdAt: now(), viewed: false };
		},

		/**
		 * Should the OPEN API refuse this session with 403 `mfa_required`? Yes for an account that
		 * must have two-factor and has none, and for one with it whose session did not pass it.
		 */
		mfaRequiredNow(): boolean {
			const account = this.currentAccount();
			if (!account) return false;
			if (hasMfa(account)) return !this.sessionPassedMfa();
			return account.mfaRequired === true;
		},

		/** `get_link_request`. Undefined is a 404. */
		linkRequest(handle: string, email: string): LinkRequestOut | undefined {
			const found = pendingLink(handle, email);
			if (!found) return undefined;
			const { application, owner, scopes } = found.request;
			return {
				application,
				owner: { ...owner },
				scopes: structuredClone(scopes),
				expires_at: new Date(found.row.expiresAt * 1000).toISOString()
			};
		},

		/** `approve_link_request`. A refusal leaves the request open, so it can be turned down. */
		approveLink(handle: string, email: string): LinkAnswer {
			const found = pendingLink(handle, email);
			if (!found) return { ok: false, kind: 'not_found' };
			const player = playerOfAccount(email);
			if (!player) return { ok: false, kind: 'not_allowed', message: LINK_NO_PLAYER };
			if (!sharedWithPartners(player, email)) {
				return { ok: false, kind: 'not_allowed', message: LINK_NOT_SHAREABLE };
			}
			found.row.used = true;
			const { clientId, application, owner, scopes } = found.request;
			if (!this.linkedApps(email).some((app) => app.application === clientId)) {
				(state.linkedApps ??= []).push({
					email,
					app: {
						application: clientId,
						name: application,
						owner: { ...owner },
						scopes: structuredClone(scopes),
						linked_at: new Date().toISOString(),
						last_used_at: null
					}
				});
			}
			return { ok: true, redirectTo: linkRedirect(found.request, { code: 'made-up-code' }) };
		},

		/** `deny_link_request`. */
		denyLink(handle: string, email: string): LinkAnswer {
			const found = pendingLink(handle, email);
			if (!found) return { ok: false, kind: 'not_found' };
			found.row.used = true;
			return { ok: true, redirectTo: linkRedirect(found.request, { error: 'access_denied' }) };
		},

		/** `list_linked_apps`: the account's apps, oldest first. */
		linkedApps(email: string): LinkedAppOut[] {
			return (state.linkedApps ?? []).filter((row) => row.email === email).map((row) => row.app);
		},

		/** `revoke_linked_app`. False is a 404: not linked to this account, or unknown. */
		removeLinkedApp(clientId: string, email: string): boolean {
			const rows = state.linkedApps ?? [];
			const kept = rows.filter((row) => row.email !== email || row.app.application !== clientId);
			state.linkedApps = kept;
			return kept.length < rows.length;
		},

		/**
		 * `get_agreements` for an account: each agreement's current version, the version it
		 * accepted, and whether it must accept the current one (backend ADR 0082).
		 */
		agreementStatuses(email: string): AgreementStatusOut[] {
			const current = state.agreementVersions ?? AGREEMENT_VERSIONS;
			const accepted = accountByEmail(email)?.accepted ?? current;
			return AGREEMENT_FIELDS.map(({ agreement }) => ({
				agreement,
				current_version: current[agreement],
				accepted_version: accepted[agreement],
				pending: accepted[agreement] < current[agreement]
			}));
		},

		/** Should the OPEN API hold this session with 403 `agreements_required`? */
		agreementsPendingNow(): boolean {
			const account = this.currentAccount();
			if (!account) return false;
			return this.agreementStatuses(account.email).some((a) => a.pending);
		},

		/**
		 * `accept_agreements`: each pending agreement's field must be JSON `true`, else one issue
		 * per refused field and nothing is recorded. A field for one that is not pending is ignored.
		 */
		acceptAgreements(email: string, body: Record<string, unknown>): AcceptAgreementsResult {
			const statuses = this.agreementStatuses(email);
			const issues: FieldIssue[] = [];
			for (const { agreement, field, message } of AGREEMENT_FIELDS) {
				const pending = statuses.find((s) => s.agreement === agreement)?.pending;
				if (pending && body[field] !== true) {
					issues.push({ field: `body.${field}`, code: 'required', message });
				}
			}
			if (issues.length > 0) return { ok: false, issues };
			const account = accountByEmail(email);
			if (account && statuses.some((s) => s.pending)) {
				account.accepted = { ...(state.agreementVersions ?? AGREEMENT_VERSIONS) };
			}
			return { ok: true, agreements: this.agreementStatuses(email) };
		},

		/** The code of the player that belongs to the signed-in account. */
		currentPlayer(): MockPlayer | undefined {
			const account = this.currentAccount();
			return account ? playerOfAccount(account.email) : undefined;
		},

		/**
		 * allauth's login: the address must be canonical, the password must match, and the address
		 * verified. Before any of that, the address's failed login limit: allauth consumes one try,
		 * refuses when over the limit (`locked`), and rolls the try back when the login succeeds.
		 */
		login(email: string, password: string): LoginResult {
			// The canonical address, the one the account lookup uses, so spaces or case do not
			// start a second count.
			const canonical = canonicalEmailSchema.safeParse(email);
			const key = canonical.success ? canonical.data : email.trim().toLowerCase();
			const failures = (state.loginFailures ??= {});
			const at = now();
			const recent = (failures[key] ?? []).filter((t) => at - t < 60 * 60);
			const locked = LOGIN_FAILED_LIMITS.some(
				(limit) => recent.filter((t) => at - t < limit.seconds).length >= limit.count
			);
			failures[key] = recent;
			if (locked) return 'locked';
			const result = this.checkLogin(email, password);
			if (result === 'mismatch') failures[key].push(at);
			return result;
		},

		/** The login itself, once the failed login limit let it through. */
		checkLogin(email: string, password: string): LoginResult {
			const canonical = canonicalEmailSchema.safeParse(email);
			const account = canonical.success ? accountByEmail(canonical.data) : undefined;
			if (!account || !account.active || account.password !== password) return 'mismatch';
			if (!account.verified) {
				state.pendingEmail = account.email;
				sendMail('verify_email', account.email);
				return 'unverified';
			}
			state.pendingEmail = null;
			// An account with two-factor stops at the code step: nobody is signed in yet.
			const stage = hasMfa(account) ? 'mfa' : null;
			state.session = {
				email: account.email,
				at: now(),
				stage,
				mfaAt: null,
				reauthAt: null,
				id: `mock-session-${nextCounter().toString(16).padStart(16, '0')}`
			};
			return stage ? 'mfa' : 'ok';
		},

		/**
		 * `GET auth/sessions`: the account's sessions, this one first, as the backend lists them.
		 * `userAgent` is this request's, which the backend stored at login.
		 */
		sessionsOf(account: MockAccount, userAgent: string): MockSessionOut[] {
			const session = state.session;
			const current: MockSessionOut[] = session
				? [
						{
							id: session.id ?? LEGACY_SESSION_ID,
							user_agent: userAgent,
							ip: MOCK_CURRENT_IP,
							created_at: Math.floor(session.at),
							is_current: true
						}
					]
				: [];
			const others = (state.otherSessions ?? [])
				.filter((other) => other.email === account.email)
				.map((other) => ({
					id: other.id,
					user_agent: other.userAgent,
					ip: other.ip,
					created_at: other.createdAt,
					is_current: false
				}));
			return [...current, ...others];
		},

		/**
		 * `DELETE auth/sessions`: end the sessions named by `ids`. An empty list, a value that is
		 * not a string, or an id that is not one of the account's sessions refuses the whole
		 * request and ends nothing (`invalid`). Ending this session signs it out (`signed_out`).
		 */
		endSessions(account: MockAccount, ids: unknown): 'invalid' | 'signed_out' | 'ok' {
			if (!Array.isArray(ids) || ids.length === 0) return 'invalid';
			if (!ids.every((id): id is string => typeof id === 'string')) return 'invalid';
			const known = new Set(this.sessionsOf(account, '').map((row) => row.id));
			if (!ids.every((id) => known.has(id))) return 'invalid';
			const ending = new Set(ids);
			state.otherSessions = (state.otherSessions ?? []).filter(
				(other) => other.email !== account.email || !ending.has(other.id)
			);
			const currentId = state.session?.id ?? LEGACY_SESSION_ID;
			if (ending.has(currentId)) {
				this.logout();
				return 'signed_out';
			}
			return 'ok';
		},

		/**
		 * Count a `DELETE accounts/me` attempt of this session and say whether it is over the limit.
		 * Every attempt counts, refused ones too, as a rate limit would.
		 */
		deleteAttemptThrottled(): boolean {
			const session = state.session;
			if (!session) return false;
			session.deleteAttempts = (session.deleteAttempts ?? 0) + 1;
			return session.deleteAttempts > DELETE_ACCOUNT_ATTEMPTS;
		},

		/**
		 * `DELETE accounts/me`: the account goes, its session ends and its organizer memberships go
		 * with it. Its player stays, unlinked, so it shows as a private player like one of an
		 * inactive account, and the same address can sign up again.
		 */
		deleteAccount(email: string): void {
			state.accounts = state.accounts.filter((a) => a.email !== email);
			for (const player of state.players) {
				if (player.accountEmail === email) player.accountEmail = null;
			}
			state.tokens = state.tokens.filter((t) => t.email !== email);
			state.outbox = state.outbox.filter((m) => m.to !== email);
			state.dataExports = (state.dataExports ?? []).filter((e) => e.email !== email);
			state.otherSessions = (state.otherSessions ?? []).filter((o) => o.email !== email);
			state.notifications = (state.notifications ?? []).filter((n) => n.email !== email);
			state.linkedApps = (state.linkedApps ?? []).filter((row) => row.email !== email);
			state.organizerInvites = (state.organizerInvites ?? []).filter(
				(invite) => invite.invitedBy !== email
			);
			if (state.session?.email === email) state.session = null;
			if (state.pendingEmail === email) state.pendingEmail = null;
			if (state.signupHold?.email === email) state.signupHold = null;
		},

		/** Logging out flushes the session: the hold goes, the refusal flag stays (ADR 0017). */
		logout(): void {
			state.session = null;
			state.pendingEmail = null;
			state.webauthnChallenge = null;
			state.signupHold = null;
		},

		/** Hold sign-up details for `email`, or bound to no account when `email` is null. */
		holdSignup(email: string | null, details: SignupDetails): void {
			state.signupHold = { email, ...details };
		},

		/** The backend's age refusal: the session is refused from now on, and the hold goes. */
		refuseSignup(): void {
			state.signupRefused = true;
			state.signupHold = null;
		},

		/**
		 * allauth's sign-up with `ACCOUNT_PREVENT_ENUMERATION`: a taken address gets the same
		 * answer as a new one, and its owner is mailed that an account exists. The details are
		 * held for the new account. A taken address holds them bound to no account, unless the
		 * session already holds details for that address (a repeated sign-up): those are kept,
		 * as the backend's `_is_held_for_login` does.
		 */
		signup(email: string, password: string, details?: SignupDetails): void {
			const normalized = normalizeEmail(email);
			if (accountByEmail(normalized)) {
				sendMail('account_exists', normalized);
				if (details && state.signupHold?.email !== normalized) this.holdSignup(null, details);
			} else {
				const passwordStamp = nextCounter();
				state.accounts.push({
					email: normalized,
					password,
					passwordStamp,
					verified: false,
					active: true,
					...(details
						? {
								signupDetails: {
									...details,
									passwordStamp,
									createdAt: new Date(now() * 1000).toISOString()
								}
							}
						: {})
				});
				sendMail('verify_email', normalized);
				if (details) this.holdSignup(normalized, details);
			}
			state.pendingEmail = normalized;
		},

		/** Field errors for an email as the sign-up form checks it, or an empty list. */
		emailIssues(email: string): { code: string; message: string }[] {
			const message = emailError(normalizeEmail(email));
			if (!message) return [];
			const code = message.includes('ASCII')
				? 'email_not_ascii'
				: message.includes('at most')
					? 'email_too_long'
					: 'invalid';
			return [{ code, message }];
		},

		tokenFor(key: string, kind: MockToken['kind']): MockToken | undefined {
			return state.tokens.find((t) => t.key === key && t.kind === kind);
		},

		/**
		 * Verify the address a key was sent for. The session stays signed out: the backend does not
		 * log in on verification. A key for an account's pending new login address changes the
		 * login (`changedLogin`): the other sessions stay signed in (backend ADR 0081) and the old
		 * address gets the change notice.
		 */
		verifyEmail(
			key: string
		): { email: string; wasPending: boolean; changedLogin: boolean } | undefined {
			const token = this.tokenFor(key, 'verify_email');
			if (!token) return undefined;
			const changing = state.accounts.find((a) => a.pendingEmail === token.email);
			if (changing) {
				const old = changing.email;
				changing.email = token.email;
				changing.verified = true;
				delete changing.pendingEmail;
				for (const player of state.players) {
					if (player.accountEmail === old) player.accountEmail = token.email;
				}
				for (const other of state.otherSessions ?? []) {
					if (other.email === old) other.email = token.email;
				}
				for (const linked of state.linkedApps ?? []) {
					if (linked.email === old) linked.email = token.email;
				}
				// An invite follows its sender, but stays with the address it was sent to.
				for (const invite of state.organizerInvites ?? []) {
					if (invite.invitedBy === old) invite.invitedBy = token.email;
				}
				// The notifications belong to the account, so they follow its new login.
				for (const notification of state.notifications ?? []) {
					if (notification.email === old) notification.email = token.email;
				}
				if (state.session?.email === old) state.session.email = token.email;
				state.tokens = state.tokens.filter((t) => t.key !== key);
				sendMail('email_changed', old);
				this.createPlayerFromSignup(changing);
				return { email: token.email, wasPending: false, changedLogin: true };
			}
			const account = accountByEmail(token.email);
			if (!account) return undefined;
			account.verified = true;
			this.createPlayerFromSignup(account);
			const wasPending = state.pendingEmail === token.email;
			state.pendingEmail = null;
			return { email: token.email, wasPending, changedLogin: false };
		},

		// `account/email` (allauth's manage email view, `ACCOUNT_CHANGE_EMAIL`)

		/** Count a call and say whether it is over `manage_email`'s 10 a minute (a 429). */
		emailRateLimited(): boolean {
			const t = now();
			const calls = (state.emailCalls ?? []).filter((at) => t - at < 60);
			const limited = calls.length >= 10;
			if (!limited) calls.push(t);
			state.emailCalls = calls;
			return limited;
		},

		/** `GET account/email`: the login, and the pending new address when there is one. */
		emailAddresses(account: MockAccount): { email: string; primary: boolean; verified: boolean }[] {
			const list = [{ email: account.email, primary: true, verified: true }];
			if (account.pendingEmail) {
				list.push({ email: account.pendingEmail, primary: false, verified: false });
			}
			return list;
		},

		/**
		 * The 400s of `POST account/email`, before any reauthentication (allauth checks the input
		 * first): a bad address, and an address this account has already, its login or the pending one
		 * (`duplicate_email`). Another account's address is not refused: the backend prevents
		 * enumeration.
		 */
		emailAddIssues(account: MockAccount, email: string): { code: string; message: string }[] {
			const issues = this.emailIssues(email);
			if (issues.length > 0) return issues;
			const address = normalizeEmail(email);
			if (address === account.email.toLowerCase() || address === account.pendingEmail) {
				return [
					{
						code: 'duplicate_email',
						message: 'This email address is already associated with this account.'
					}
				];
			}
			return [];
		},

		/** `POST account/email`: a new pending address, and a link sent to it. It replaces an earlier one. */
		addEmail(account: MockAccount, email: string): void {
			const address = normalizeEmail(email);
			if (account.pendingEmail) {
				const earlier = account.pendingEmail;
				state.tokens = state.tokens.filter((t) => t.email !== earlier);
			}
			account.pendingEmail = address;
			sendMail('verify_email', address);
		},

		/** `PUT account/email`: send the link again. False when there is no such pending address. */
		resendEmail(account: MockAccount, email: string): boolean {
			if (!account.pendingEmail || account.pendingEmail !== normalizeEmail(email)) return false;
			const address = account.pendingEmail;
			state.tokens = state.tokens.filter((t) => t.email !== address);
			sendMail('verify_email', address);
			return true;
		},

		/** `DELETE account/email`: drop the pending address, which cancels the change. */
		removeEmail(account: MockAccount, email: string): boolean {
			if (!account.pendingEmail || account.pendingEmail !== normalizeEmail(email)) return false;
			const address = account.pendingEmail;
			state.tokens = state.tokens.filter((t) => t.email !== address);
			delete account.pendingEmail;
			return true;
		},

		requestPasswordReset(email: string): void {
			const canonical = canonicalEmailSchema.safeParse(email);
			if (!canonical.success) return;
			const account = accountByEmail(canonical.data);
			if (account?.active) sendMail('reset_password', account.email);
		},

		/** Set a new password with a reset key. The key works once. */
		resetPassword(key: string, password: string): boolean {
			const token = this.tokenFor(key, 'reset_password');
			const account = token ? accountByEmail(token.email) : undefined;
			if (!token || !account) return false;
			account.password = password;
			account.passwordStamp = nextCounter();
			// allauth clears the address's failed logins on a reset (`_delete_login_attempts_cached_email`).
			if (state.loginFailures) delete state.loginFailures[account.email.toLowerCase()];
			// Proving the mailbox is enough to count the address as verified.
			account.verified = true;
			state.tokens = state.tokens.filter((t) => t.key !== key);
			// A reset ends every session of the account (backend ADR 0047).
			state.otherSessions = (state.otherSessions ?? []).filter((o) => o.email !== account.email);
			if (state.session?.email === account.email) this.logout();
			return true;
		},

		/**
		 * `account/password/change` for the signed-in account, once the handler has checked the
		 * passwords: the new one is stored, and every other session of the account ends, as the
		 * backend's `ChangePasswordView` does (ADR 0047). This session stays signed in.
		 */
		changePassword(account: MockAccount, password: string): void {
			account.password = password;
			account.passwordStamp = nextCounter();
			state.otherSessions = (state.otherSessions ?? []).filter((o) => o.email !== account.email);
		},

		// Data export (backend ADR 0051)

		/**
		 * Count a reauthenticated data export request of the account and say whether it is over
		 * the limit. Requests refused for want of a reauthentication do not count here, as in the
		 * backend.
		 */
		dataExportThrottled(email: string): boolean {
			const counts = (state.dataExportRequests ??= {});
			counts[email] = (counts[email] ?? 0) + 1;
			return counts[email] > DATA_EXPORT_REQUESTS;
		},

		/**
		 * `request_data_export`: replace any earlier export of the account with one at the mock
		 * key, built at once, and email the link. Returns when it was stored.
		 */
		requestDataExport(email: string): string {
			const exports = (state.dataExports ?? []).filter((e) => e.email !== email);
			exports.push({ email, key: MOCK_KEYS.dataExport });
			state.dataExports = exports;
			state.outbox.push({ kind: 'data_export', to: email, key: MOCK_KEYS.dataExport });
			this.notify(email, 'data_export_ready', null);
			return new Date().toISOString();
		},

		/** Make an unread notification for the account, as the backend's `notify()` does. */
		notify(email: string, kind: MockNotification['kind'], match: string | null): MockNotification {
			const counter = (state.notificationCounter ?? 0) + 1;
			state.notificationCounter = counter;
			const notification: MockNotification = {
				email,
				handle: `mock-notice-new-${counter}`,
				kind,
				match,
				createdAt: Math.floor(now()),
				readAt: null
			};
			(state.notifications ??= []).push(notification);
			return notification;
		},

		/**
		 * `list_my_notifications`: the account's notifications, newest first, a page of them, with
		 * how many there are and how many are unread.
		 */
		listNotifications(
			email: string,
			limit: number,
			offset: number
		): components['schemas']['NotificationListOut'] {
			const mine = (state.notifications ?? []).filter((n) => n.email === email).reverse();
			return {
				items: mine.slice(offset, offset + limit).map((n) => ({
					handle: n.handle,
					kind: n.kind,
					match: n.match,
					created_at: new Date(n.createdAt * 1000).toISOString(),
					read_at: n.readAt === null ? null : new Date(n.readAt * 1000).toISOString()
				})),
				count: mine.length,
				unread_count: mine.filter((n) => n.readAt === null).length
			};
		},

		/**
		 * `mark_notification_read`: false for an unknown handle and for another account's, which
		 * the backend answers with the same 404. Marking it again changes nothing.
		 */
		markNotificationRead(email: string, handle: string): boolean {
			const notification = (state.notifications ?? []).find(
				(n) => n.email === email && n.handle === handle
			);
			if (!notification) return false;
			notification.readAt ??= Math.floor(now());
			return true;
		},

		/** `mark_all_notifications_read`: how many of the account's unread ones it marked. */
		markAllNotificationsRead(email: string): number {
			let marked = 0;
			for (const n of state.notifications ?? []) {
				if (n.email === email && n.readAt === null) {
					n.readAt = Math.floor(now());
					marked++;
				}
			}
			return marked;
		},

		/**
		 * `download_data_export`: the account's export when `key` is its key, then gone, so the
		 * key works once. Any other key, or another account's, is null (the same 404).
		 */
		takeDataExport(email: string, key: string): DataExportOut | null {
			const exports = state.dataExports ?? [];
			const index = exports.findIndex((e) => e.email === email && e.key === key);
			const account = accountByEmail(email);
			if (index === -1 || !account) return null;
			exports.splice(index, 1);
			const player = playerOfAccount(email);
			return {
				format_version: '4',
				generated_at: new Date().toISOString(),
				account: {
					email: account.email,
					date_joined: '2025-01-15T12:00:00Z',
					last_login: new Date().toISOString(),
					is_active: account.active,
					is_staff: account.staff ?? false,
					is_superuser: false,
					groups: [],
					permissions: []
				},
				profile: player ? this.myPlayerOut(player) : null,
				// The mock's pictures are SVG, not the WebP the export holds, so it sends none.
				profile_picture: null,
				picture_reports: (state.pictureReports ?? [])
					.filter((r) => r.email === email)
					.map((r) => ({
						player: r.player,
						reason: r.reason,
						created_at: r.createdAt,
						closed_at: null
					})),
				// What the player allowed goes with the app. Allowing it again moves `granted_at` in the
				// backend. The mock leaves it as it was.
				link_consents: this.linkedApps(email).map((app) => ({
					application: app.application,
					scope: exportScope(app),
					first_granted_at: app.linked_at,
					granted_at: app.linked_at
				})),
				linked_apps: this.linkedApps(email).map((app) => ({
					application: app.application,
					name: app.name,
					scope: exportScope(app),
					linked_at: app.linked_at,
					last_used_at: app.last_used_at
				})),
				email_addresses: [],
				agreements: [],
				audit_events: [],
				club_roles: [],
				confirmations: [],
				matches: [],
				mfa_methods: [],
				notifications: [],
				oauth: [],
				organizer_memberships: structuredClone(account.organizers ?? []),
				organizer_reports: [],
				organizer_verification_requests: [],
				partner_applications: [],
				platform_player_links: [],
				push_subscriptions: [],
				rating_history: [],
				ratings: {},
				sessions: [],
				signup_hold: account.signupDetails
					? {
							first_name: account.signupDetails.firstName,
							last_name: account.signupDetails.lastName,
							birth_year: account.signupDetails.birthYear,
							birth_month: account.signupDetails.birthMonth,
							gender_division: account.signupDetails.genderDivision,
							city: account.signupDetails.city,
							region: account.signupDetails.region,
							created_at: account.signupDetails.createdAt
						}
					: null,
				submission_batches: [],
				submitted_matches: [],
				void_disputes: [],
				vouches: []
			};
		},

		// Players: `me/player` and the public profile (backend#124)

		myPlayerOut(player: MockPlayer): MyPlayerOut {
			return {
				code: player.code,
				display_name: player.displayName,
				first_name: player.firstName,
				last_name: player.lastName,
				// The API sends whole numbers, so a removed birth date is 0 here.
				birth_year: player.birthYear ?? 0,
				birth_month: player.birthMonth ?? 0,
				gender_division: player.genderDivision,
				city: player.city,
				region: player.region,
				privacy: { ...player.privacy },
				name_format_locked: isNameFormatLocked(player.birthYear, player.birthMonth),
				home_club: null,
				// The player always sees their own picture.
				picture: pictureOut(player),
				picture_upload_allowed: pictureUploadAllowed(player)
			};
		},

		/** The details stored for the account, or null. */
		storedSignupDetails(email: string): SignupDetails | null {
			const stored = accountByEmail(email)?.signupDetails;
			return stored ? detailsOf(stored) : null;
		},

		/** Store details for an account under its current password, as sign-up does. */
		storeSignupDetails(email: string, details: SignupDetails): void {
			const account = accountByEmail(email);
			if (!account) return;
			account.passwordStamp ??= nextCounter();
			account.signupDetails = {
				...details,
				passwordStamp: account.passwordStamp,
				createdAt: new Date(now() * 1000).toISOString()
			};
		},

		/**
		 * `get_my_signup_details`: the stored details of an account whose login address is
		 * verified, else null (one 404 for both).
		 */
		waitingSignupDetails(email: string): SignupDetails | null {
			const account = accountByEmail(email);
			if (!account?.verified || !account.signupDetails) return null;
			return detailsOf(account.signupDetails);
		},

		/**
		 * `create_player_from_hold`, when the login address is verified: the player from the
		 * stored details, only while the sign-up password stands. An account with a player loses
		 * its row instead. A refused create keeps the row and never fails the verification.
		 */
		createPlayerFromSignup(account: MockAccount): void {
			const stored = account.signupDetails;
			if (!account.verified || !stored) return;
			if (playerOfAccount(account.email)) {
				delete account.signupDetails;
				return;
			}
			if (account.passwordStamp === undefined || account.passwordStamp !== stored.passwordStamp) {
				return;
			}
			const made = makePlayer(account.email, stored.firstName, stored.lastName, {
				birth_year: stored.birthYear,
				birth_month: stored.birthMonth,
				gender_division: stored.genderDivision,
				city: stored.city,
				region: stored.region
			});
			if (made.ok) dropSignupDetails(account);
		},

		/**
		 * `create_my_player` after the body passed the schema: 403 for an unverified email, 200
		 * with the player an account has (which drops its details), the session's age refusal.
		 * Then the stored details when the body sends no profile field, or the body when it does;
		 * without stored details, the session's hold for this account, then the body with its
		 * missing details. Then the age, then the model's other checks. An under-13 or future age
		 * refuses the session, as sign-up does, whatever else is wrong. A 201 drops the details;
		 * any other failure keeps them, so the create can be tried again.
		 */
		createMyPlayer(email: string, body: PlayerCreateIn): CreatePlayerResult {
			const account = accountByEmail(email);
			if (!account?.verified) return { ok: false, kind: 'unverified' };
			const existing = playerOfAccount(email);
			if (existing) {
				dropSignupDetails(account);
				return { ok: true, player: existing, created: false };
			}
			if (state.signupRefused) return { ok: false, kind: 'validation', issues: [AGE_REFUSAL] };
			const stored = account.signupDetails;
			const sendsProfile = PROFILE_FIELDS.some((field) => body[field] != null);
			const session = state.signupHold?.email === email ? state.signupHold : null;
			const held = sendsProfile && stored ? null : (stored ?? session);
			let first: string;
			let last: string;
			let nameIssues: FieldIssue[] = [];
			let values: ProfileValues;
			if (held) {
				[first, last] = [held.firstName, held.lastName];
				values = {
					birth_year: held.birthYear,
					birth_month: held.birthMonth,
					gender_division: held.genderDivision,
					city: held.city,
					region: held.region
				};
			} else {
				const missing = missingIssues(body);
				if (missing.length > 0) return { ok: false, kind: 'validation', issues: missing };
				// `PlayerNamesForm`: signup's checks on the body's names.
				const names = signupNameIssues(body);
				[first, last] = [names.first, names.last];
				nameIssues = names.issues.map(({ param, code, message }) => ({
					field: `body.${param}`,
					code,
					message
				}));
				values = {
					birth_year: body.birth_year as number,
					birth_month: body.birth_month as number,
					gender_division: body.gender_division,
					city: body.city,
					region: body.region
				};
			}
			const made = makePlayer(email, first, last, values, nameIssues);
			if (!made.ok) {
				if (made.age) {
					this.refuseSignup();
					return { ok: false, kind: 'validation', issues: [AGE_REFUSAL] };
				}
				return { ok: false, kind: 'validation', issues: made.issues };
			}
			dropSignupDetails(account);
			return { ok: true, player: made.player, created: true };
		},

		/**
		 * `update_my_player` after the body passed the schema: only the fields sent change, and
		 * a refused profile or privacy change changes nothing. Returns the model's issues.
		 */
		updateMyPlayer(player: MockPlayer, body: PlayerUpdateIn): FieldIssue[] {
			const { privacy, ...profile } = body;
			const { issues, clean } = profileIssues(profile);
			if (issues.length > 0) return issues;
			const formatIssues = nameFormatIssues(
				player.privacy.name_format,
				isNameFormatLocked(player.birthYear, player.birthMonth),
				privacy
			);
			if (formatIssues.length > 0) return formatIssues;
			const widenIssues = widenBefore18Issues(
				player.privacy,
				isNameFormatLocked(player.birthYear, player.birthMonth),
				privacy
			);
			if (widenIssues.length > 0) return widenIssues;
			const privacyIssues = privacyNullIssues(privacy);
			if (privacyIssues.length > 0) return privacyIssues;
			if (clean.city != null) player.city = clean.city;
			if (clean.region != null) player.region = clean.region;
			if (privacy) Object.assign(player.privacy, privacy);
			// `_rebuild_display_name`: a player with no stored names keeps the display name.
			if (privacy?.name_format && player.firstName && player.lastName) {
				player.displayName = displayNameFor(
					player.firstName,
					player.lastName,
					player.privacy.name_format as NameFormat
				);
			}
			return [];
		},

		/**
		 * `get_player`: a player as the signed-in viewer sees them, or undefined when hidden
		 * (inactive account). Like `PlayerPrivacy.visible_to`, the city and region go to the
		 * owner, or to another active viewer when the setting is `signed_in`. Empty ones are
		 * null, so the answer never tells hidden from empty.
		 */
		publicProfile(code: string, viewerEmail: string): PlayerProfileOut | undefined {
			const player = playerByCode(code);
			if (!player || !this.isListed(player)) return undefined;
			const viewer = accountByEmail(viewerEmail);
			const { birthYear, birthMonth } = player;
			const visible = (
				setting: 'city_region_visibility' | 'gender_division_visibility' | 'age_group_visibility'
			) =>
				viewer?.active === true &&
				(viewer.email === player.accountEmail || player.privacy[setting] === 'signed_in');
			const shown = visible('city_region_visibility');
			const ageShown = birthYear !== null && birthMonth !== null && visible('age_group_visibility');
			return {
				code: player.code,
				display_name: player.displayName,
				city: shown ? player.city || null : null,
				region: shown ? player.region || null : null,
				home_club: null,
				// The age and the age group share one setting (ADR 0132). The app never shows the group.
				gender_division: visible('gender_division_visibility') ? player.genderDivision : null,
				age: ageShown ? shownAge(birthYear, birthMonth) : null,
				age_group: ageShown ? ageGroup(birthYear, birthMonth) : null,
				picture: pictureShownTo(player, viewer) ? pictureOut(player) : null
			};
		},

		/** Whether the public may see this player at all: the account must be active. */
		isListed(player: MockPlayer): boolean {
			const account = player.accountEmail ? accountByEmail(player.accountEmail) : undefined;
			return account?.active ?? false;
		},

		/**
		 * `get_player_ratings`: a player's current ratings as the viewer sees them, or undefined
		 * (a 404) for an unknown or inactive player. Every signed-in viewer sees them (backend ADR
		 * 0097), but another viewer gets the doubles categories only while the gender division is
		 * shown to them (`_shown_formats`).
		 */
		ratingsFor(code: string, viewerEmail: string): PlayerRatingsOut | undefined {
			const player = playerByCode(code);
			if (!player || !this.isListed(player)) return undefined;
			const own = player.accountEmail === viewerEmail;
			const all = structuredClone(state.ratings[code] ?? {});
			const ratings = this.showsCategories(player, viewerEmail)
				? all
				: { singles: all.singles, doubles: all.doubles };
			for (const format of Object.keys(ratings) as (keyof RatingsByFormat)[]) {
				if (!ratings[format]) delete ratings[format];
			}
			return {
				code: player.code,
				profile_url: `${PUBLIC_PROFILE_URL}${player.code}`,
				demonstration: true,
				ratings: hideDoublesCategoryStats(ratings, own)
			};
		},

		/**
		 * `get_player_ratings` as the rating lookup sends it: `ratingsFor` plus each rating's
		 * percentile. The mock never works one out, so each is null, as the backend sends it when
		 * it has none.
		 */
		ratingLookupFor(code: string, viewerEmail: string): PlayerRatingLookupOut | undefined {
			const out = this.ratingsFor(code, viewerEmail);
			if (!out) return undefined;
			const ratings: PlayerRatingLookupOut['ratings'] = {};
			for (const [format, rating] of Object.entries(out.ratings)) {
				ratings[format] = { ...rating, percentile: null };
			}
			return { ...out, ratings };
		},

		/**
		 * `_shown_formats`: whether the viewer may see a player's ratings in the doubles
		 * categories (mixed, men's and women's), which name the gender division (backend ADR
		 * 0097). The player always does, anyone else only while the division is shown to them.
		 */
		showsCategories(player: MockPlayer, viewerEmail: string): boolean {
			if (player.accountEmail === viewerEmail) return true;
			return (
				accountByEmail(viewerEmail)?.active === true &&
				player.privacy.gender_division_visibility === 'signed_in'
			);
		},

		/**
		 * `get_player_stats`: a player's stats as the viewer sees them, or undefined (a 404) for an
		 * unknown or inactive player, and for another viewer when `stats_visibility` is private.
		 * The player always sees their own, in every format. Anyone else gets singles and overall
		 * doubles only. The partner and opponent means need no other setting (backend ADR 0097).
		 * The stats are fixed fixture data: recording a match here changes nothing.
		 */
		statsFor(code: string, viewerEmail: string): PlayerStatsOut | undefined {
			const player = playerByCode(code);
			if (!player || !this.isListed(player)) return undefined;
			const own = player.accountEmail === viewerEmail;
			if (!own && player.privacy.stats_visibility !== 'signed_in') return undefined;
			const key = PLAYERS.find((p) => p.code === code)?.key;
			const all: StatsByFormat = structuredClone((key && STATS[key]) || {});
			if (own) return { code: player.code, demonstration: true, stats: all };
			const shown: StatsByFormat = {};
			for (const format of ['singles', 'doubles'] as const) {
				const entry = all[format];
				if (entry) shown[format] = entry;
			}
			return { code: player.code, demonstration: true, stats: shown };
		},

		/**
		 * `list_player_rating_history`: one page of a player's rating history, newest first, or
		 * undefined (a 404) for an unknown code, and for another viewer when the player's account
		 * is inactive. Every signed-in viewer sees it (backend ADR 0097). The player always sees
		 * their own, with every match. Anyone else gets the doubles categories' rows only while the
		 * gender division is shown to them, and sees a match only as the backend shows it
		 * (`showsMatchTo`).
		 * The history is fixed fixture data: recording a match here adds no change.
		 */
		ratingHistoryFor(
			code: string,
			viewerEmail: string,
			limit: number,
			offset: number
		): PagedRatingHistoryItemOut | undefined {
			const player = playerByCode(code);
			if (!player) return undefined;
			const own = player.accountEmail === viewerEmail;
			if (!own && !this.isListed(player)) return undefined;
			const key = PLAYERS.find((p) => p.code === code)?.key;
			const categories = this.showsCategories(player, viewerEmail);
			const all = ((key && RATING_HISTORY[key]) || []).filter(
				(item) => categories || item.rating_format === 'singles' || item.rating_format === 'doubles'
			);
			const items = structuredClone(all.slice(offset, offset + limit)).map((item) =>
				own || this.showsMatchTo(item, player, viewerEmail) ? item : { ...item, match: null }
			);
			return { items, count: all.length };
		},

		/**
		 * Whether another viewer sees the match behind a history row, as the backend decides it
		 * (backend#359, `_visible_match` in apps/ratings/api.py): only for a live update from a
		 * singles match that is confirmed now, while the opponent's account is active, so their
		 * ratings are shown to the viewer (`rating_shown_to`, backend ADR 0097). A hold is not
		 * checked. A doubles match's code is never shown to anyone but the player, because
		 * it would name their partner and opponents.
		 */
		showsMatchTo(item: RatingHistoryItemOut, player: MockPlayer, viewerEmail: string): boolean {
			if (item.kind !== 'live_update' || item.rating_format !== 'singles' || !item.match) {
				return false;
			}
			const match = this.matchByCode(item.match);
			if (!match || match.format !== 'singles' || match.status !== 'confirmed') {
				return false;
			}
			const opponentCode = [...match.teamA, ...match.teamB].find((c) => c !== player.code);
			const opponent = opponentCode ? playerByCode(opponentCode) : undefined;
			if (!opponent) return false;
			if (opponent.accountEmail === viewerEmail) return true;
			return this.isListed(opponent);
		},

		// Matches

		/** A match as the viewer sees it. A player with an inactive account is private to everyone else. */
		matchOut(match: MockMatch, viewerEmail: string | null): MatchOut {
			const participant = (code: string) => {
				const player = playerByCode(code);
				if (!player) return { code: null, display_name: PRIVATE_PLAYER_NAME };
				const account = player.accountEmail ? accountByEmail(player.accountEmail) : undefined;
				const isViewer = viewerEmail !== null && player.accountEmail === viewerEmail;
				if (!account?.active && !isViewer) return { code: null, display_name: PRIVATE_PLAYER_NAME };
				return { code: player.code, display_name: player.displayName };
			};
			const own = viewerEmail ? playerOfAccount(viewerEmail) : undefined;
			const onA = own !== undefined && match.teamA.includes(own.code);
			const onB = own !== undefined && match.teamB.includes(own.code);
			const confirmedBy = (team: string[]) =>
				match.decisions.some((d) => d.decision === 'confirm' && team.includes(d.player));
			// The latest decision this player recorded, as the backend reports it.
			const latest =
				onA || onB ? match.decisions.findLast((d) => d.player === own?.code) : undefined;
			const viewer = onA || onB ? own?.code : undefined;
			return {
				code: match.code,
				my_team: onA ? 'A' : onB ? 'B' : null,
				my_decision: latest?.decision ?? 'none',
				confirmed_by_team:
					onA || onB ? { a: confirmedBy(match.teamA), b: confirmedBy(match.teamB) } : null,
				created_at: match.createdAt,
				status: match.status,
				format: match.format,
				played_on: match.playedOn,
				best_of: match.bestOf,
				scoring_type: match.scoringType,
				game_target: match.gameTarget,
				win_by: match.winBy ?? 2,
				score_cap: match.scoreCap ?? null,
				team_a: match.teamA.map(participant),
				team_b: match.teamB.map(participant),
				games: match.games.map((g, i) => ({ number: i + 1, team_a: g.a, team_b: g.b })),
				event: match.event ? { ...match.event } : null,
				club: match.club ? { ...match.club } : null,
				sent_by_app: match.sentByApp ? { ...match.sentByApp } : null,
				void_dispute: voidDisputeOut(
					match,
					viewer,
					viewerEmail !== null && this.maySettleVoid(viewerEmail, match)
				),
				viewer_state: own && (onA || onB) ? viewerStateOf(match, own.code) : null,
				can_dispute: viewer !== undefined && canDispute(match, viewer),
				can_withdraw_dispute: viewer !== undefined && openDisputes(match).has(viewer)
			};
		},

		/**
		 * A match as `GET me/matches` and `GET matches/{code}` send it: `matchOut` plus the change it
		 * made to the viewer's rating. Null unless the match counts now (confirmed and not held) and has a made-up change.
		 */
		myMatchOut(match: MockMatch, viewerEmail: string): MyMatchOut {
			const counts = match.status === 'confirmed' && !match.hold;
			return {
				...this.matchOut(match, viewerEmail),
				rating_change:
					counts && match.ratingDelta !== undefined
						? { delta: match.ratingDelta, demonstration: true, provisional: false }
						: null
			};
		},

		matchByCode(code: string): MockMatch | undefined {
			return state.matches.find((m) => m.code === code);
		},

		/**
		 * `get_match`: a match in any status, for a player who played in it. Everyone else, with
		 * an unknown code or not, gets undefined (a 404 in the API). Organizers get no more than
		 * other accounts.
		 */
		matchForParticipant(email: string, code: string): MockMatch | undefined {
			const match = this.matchByCode(code);
			const own = playerOfAccount(email);
			if (!match || !own || ![...match.teamA, ...match.teamB].includes(own.code)) return undefined;
			return match;
		},

		/**
		 * `create_match` after the request body has passed schema validation. Follows
		 * `apps/matches/api.py`: the submitter must play in it (403), every code must belong to
		 * a player (422), the score rules (422), then the duplicate check (409). The new match
		 * stays pending with the submitter's confirmation, so it waits on the other team.
		 */
		submitMatch(email: string, body: MatchCreateIn): SubmitResult {
			const own = playerOfAccount(email);
			const submitted = new Set(
				[...body.team_a, ...body.team_b].map(normalizePlayer).filter((c): c is string => c !== null)
			);
			if (!own || !submitted.has(own.code)) return { ok: false, kind: 'forbidden' };

			const unknown = unknownPlayers(body);
			if (unknown.length > 0) return { ok: false, kind: 'validation', issues: unknown };

			const checked = checkMatch(body, earliestPlayedOn());
			if (!checked.ok) return { ok: false, kind: 'validation', issues: checked.issues };
			const duplicate = repeatedMatch(checked.fields);
			if (duplicate) return { ok: false, kind: 'duplicate', existing: duplicate.code };

			const match: MockMatch = {
				...checked.fields,
				code: buildCode('match', counterCode(nextCounter(), 11, 'NEW')),
				status: 'pending',
				submittedBy: email,
				seq: nextSeq(),
				createdAt: new Date().toISOString(),
				// The submission is the submitter's own confirmation (backend #197).
				decisions: [{ player: own.code, decision: 'confirm' }]
			};
			state.matches.push(match);
			return { ok: true, match };
		},

		/**
		 * `correct_match` after the request body has passed schema validation (backend#267). Follows
		 * `apps/matches/api.py`: anyone who did not play, and a match with an Event or Club or one an
		 * app sent, get the unknown-code 404 first. A match that is not pending or disputed is a 409. Then every code
		 * must belong to a player (422), the teams must be the match's own two, in either order (404),
		 * the score rules (422) and the duplicate check (409). The old match is voided, and the
		 * correction is pending with the corrector's confirmation, submitted by the corrector. A
		 * scoring type, game target, win-by or score cap left out is the old match's, and a null score
		 * cap removes it.
		 */
		correctMatch(email: string, code: string, body: MatchCreateIn): CorrectResult {
			const old = this.matchByCode(code);
			const own = playerOfAccount(email);
			if (
				!old ||
				!own ||
				old.event ||
				old.club ||
				old.sentByApp ||
				![...old.teamA, ...old.teamB].includes(own.code)
			) {
				return { ok: false, kind: 'not_found' };
			}
			if (old.status !== 'pending' && old.status !== 'disputed') {
				return { ok: false, kind: 'conflict' };
			}
			return replaceMatch(old, body, email, own.code, false);
		},

		/**
		 * `workflow.confirm_match` and `workflow.dispute_match` for a participant. Anyone who
		 * did not play gets the unknown-code 404. A disputed or voided match cannot be
		 * confirmed, and a voided one cannot be disputed (409).
		 */
		changeMatch(email: string, code: string, action: 'confirm' | 'dispute'): ChangeResult {
			const match = this.matchByCode(code);
			const own = playerOfAccount(email);
			if (!match || !own || ![...match.teamA, ...match.teamB].includes(own.code)) {
				return { ok: false, kind: 'not_found' };
			}
			const has = (decision: MockDecision['decision']) =>
				match.decisions.some((d) => d.player === own.code && d.decision === decision);
			const record = (decision: MockDecision['decision']): boolean => {
				if (has(decision)) return false;
				match.decisions.push({ player: own.code, decision });
				return true;
			};

			if (action === 'confirm') {
				if (match.status !== 'pending' && match.status !== 'confirmed') {
					return { ok: false, kind: 'conflict' };
				}
				record('confirm');
				if (match.status === 'pending' && this.bothTeamsConfirmed(match)) {
					match.status = 'confirmed';
				}
				return { ok: true, match };
			}
			if (match.status === 'voided') return { ok: false, kind: 'conflict' };
			// A player disputes a match once: a repeat, also after they withdrew, changes nothing.
			const added = record('dispute');
			if (added && match.status !== 'disputed') {
				match.disputedFrom = match.status;
				match.disputedSince = match.decisions.length - 1;
				match.status = 'disputed';
			}
			return { ok: true, match };
		},

		/**
		 * `workflow.withdraw_dispute` for a participant. Anyone who did not play gets the
		 * unknown-code 404. A voided match is a 409 first, even after a withdraw. A repeat withdraw
		 * changes nothing. A match that is not disputed, or has no open dispute of theirs, is a 409.
		 * The match stays disputed while another player's dispute is open, and goes back to how it
		 * was before the dispute once none is.
		 */
		withdrawDispute(email: string, code: string): ChangeResult {
			const match = this.matchByCode(code);
			const own = playerOfAccount(email);
			if (!match || !own || ![...match.teamA, ...match.teamB].includes(own.code)) {
				return { ok: false, kind: 'not_found' };
			}
			if (match.status === 'voided') return { ok: false, kind: 'conflict' };
			if (match.decisions.some((d) => d.player === own.code && d.decision === 'withdraw')) {
				return { ok: true, match };
			}
			const open = openDisputes(match);
			if (!open.has(own.code)) return { ok: false, kind: 'conflict' };
			match.decisions.push({ player: own.code, decision: 'withdraw' });
			if (open.size === 1) {
				match.status = match.disputedFrom ?? 'pending';
				endDisputedPeriod(match);
			}
			return { ok: true, match };
		},

		bothTeamsConfirmed(match: MockMatch): boolean {
			const confirmed = new Set(
				match.decisions.filter((d) => d.decision === 'confirm').map((d) => d.player)
			);
			return match.teamA.some((c) => confirmed.has(c)) && match.teamB.some((c) => confirmed.has(c));
		},

		/**
		 * `list_player_matches`. The player sees every status. Anyone else signed in sees
		 * confirmed matches only (backend ADR 0097), and a 404 when the account is inactive.
		 */
		listPlayerMatches(
			viewerEmail: string,
			code: string,
			limit: number,
			offset: number
		): ListResult {
			const player = playerByCode(code);
			if (!player) return { ok: false, kind: 'not_found' };
			const isOwn = player.accountEmail === viewerEmail;
			if (!isOwn && !this.isListed(player)) return { ok: false, kind: 'not_found' };
			const all = state.matches
				.filter((m) => [...m.teamA, ...m.teamB].includes(code))
				.filter((m) => isOwn || m.status === 'confirmed')
				.sort(newestFirst);
			return { ok: true, items: all.slice(offset, offset + limit), count: all.length };
		},

		/**
		 * `list_matches_awaiting_confirmation`: pending matches the signed-in account's player
		 * played in where no one on their team has confirmed yet, newest first. An account with no
		 * player gets an empty page. A disputed or voided match is never pending, so never listed.
		 */
		listAwaitingConfirmation(
			viewerEmail: string,
			limit: number,
			offset: number
		): { items: MockMatch[]; count: number } {
			const own = playerOfAccount(viewerEmail);
			if (!own) return { items: [], count: 0 };
			const all = state.matches
				.filter((m) => {
					if (m.status !== 'pending') return false;
					const team = m.teamA.includes(own.code)
						? m.teamA
						: m.teamB.includes(own.code)
							? m.teamB
							: null;
					return (
						team !== null &&
						!m.decisions.some((d) => d.decision === 'confirm' && team.includes(d.player))
					);
				})
				.sort(newestFirst);
			return { items: all.slice(offset, offset + limit), count: all.length };
		},

		/**
		 * `list_my_matches` (backend#407): the matches the signed-in account's player played in
		 * whose one state (`viewer_state`, `viewerStateOf`) is any of `states`, newest first. No
		 * states lists every match the player played in. An account with no player gets an empty
		 * page.
		 *
		 * The backend still filters each state on its own today, so a held confirmed match is in
		 * both On hold and Confirmed there. backend#445 changes `show` to this one-state rule, so
		 * each Matches pill lists exactly the matches with its tag. The mocks follow backend#445.
		 */
		listMyMatches(
			viewerEmail: string,
			states: readonly MyMatchState[],
			limit: number,
			offset: number,
			format: MatchOut['format'] | null = null
		): { items: MockMatch[]; count: number } {
			const own = playerOfAccount(viewerEmail);
			if (!own) return { items: [], count: 0 };
			// `format` (backend#645) narrows before paging, so `count` covers only the matching matches.
			const all = state.matches
				.filter((m) => [...m.teamA, ...m.teamB].includes(own.code))
				.filter((m) => format === null || m.format === format)
				.filter((m) => states.length === 0 || states.includes(viewerStateOf(m, own.code)))
				.sort(newestFirst);
			return { items: all.slice(offset, offset + limit), count: all.length };
		},

		/**
		 * `list_my_disputes`: the disputed matches the signed-in account's player played in,
		 * whoever disputed them, newest first. An account with no player gets an empty page.
		 */
		listMyDisputes(
			viewerEmail: string,
			limit: number,
			offset: number
		): { items: MockMatch[]; count: number } {
			const own = playerOfAccount(viewerEmail);
			if (!own) return { items: [], count: 0 };
			const all = state.matches
				.filter((m) => m.status === 'disputed' && [...m.teamA, ...m.teamB].includes(own.code))
				.sort(newestFirst);
			return { items: all.slice(offset, offset + limit), count: all.length };
		},

		/**
		 * `list_my_holds` for a player: the held matches with no Event and no Club the signed-in
		 * account's player played in, newest first, that are not voided. `vouched` is true once a
		 * player on their team vouched. An Event match is for its organizer's members, which the
		 * mock's holds list doesn't serve, and nobody vouches for a Club-only match, so neither is
		 * listed.
		 */
		listMyHolds(
			viewerEmail: string,
			limit: number,
			offset: number
		): { items: { match: MockMatch; vouched: boolean }[]; count: number } {
			const own = playerOfAccount(viewerEmail);
			if (!own) return { items: [], count: 0 };
			const all = state.matches
				.filter(
					(m) =>
						m.hold &&
						m.status !== 'voided' &&
						!m.event &&
						!m.club &&
						[...m.teamA, ...m.teamB].includes(own.code)
				)
				.sort(newestFirst)
				.map((match) => {
					const team = match.teamA.includes(own.code) ? 'A' : 'B';
					return { match, vouched: match.hold!.vouched.includes(team) };
				});
			return { items: all.slice(offset, offset + limit), count: all.length };
		},

		/**
		 * `workflow.vouch_for_match` for a player of a match with no Event and no Club. Anyone who
		 * did not play, and a player of a match with an Event or a Club, gets the unknown-code 404.
		 * A voided match, and a match no hold keeps, are a 409. A repeat changes nothing. The hold
		 * ends once a player of each team vouched and the other match was vouched for.
		 */
		vouch(email: string, code: string): ChangeResult {
			const match = this.matchByCode(code);
			const own = playerOfAccount(email);
			if (
				!match ||
				!own ||
				match.event ||
				match.club ||
				![...match.teamA, ...match.teamB].includes(own.code)
			) {
				return { ok: false, kind: 'not_found' };
			}
			if (match.status === 'voided' || !match.hold) return { ok: false, kind: 'conflict' };
			const team = match.teamA.includes(own.code) ? 'A' : 'B';
			if (!match.hold.vouched.includes(team)) match.hold.vouched.push(team);
			if (match.hold.vouched.length === 2 && match.hold.otherVouched) delete match.hold;
			return { ok: true, match };
		},

		// Settling disputes on an organizer's Event matches (backend ADR 0034, backend#273)

		/**
		 * `can_settle_dispute` without the status: the account is a member of the verified
		 * organizer that ran the match's Event, has two-factor, and its player plays neither in the
		 * match nor in an earlier or later version of it (a corrected match).
		 */
		maySettle(email: string, match: MockMatch): boolean {
			const account = accountByEmail(email);
			if (!account || !hasMfa(account) || !match.event) return false;
			const organizer = match.event.organizer;
			if (!membershipOf(account, organizer)?.verified || onHold(account, organizer)) return false;
			return !playsInVersions(email, match);
		},

		/** `list_organizer_disputes`: the disputed matches the account may settle, newest first. */
		listOrganizerDisputes(
			email: string,
			limit: number,
			offset: number
		): { items: MockMatch[]; count: number } {
			const all = state.matches
				.filter((m) => m.status === 'disputed' && this.maySettle(email, m))
				.sort(newestFirst);
			return { items: all.slice(offset, offset + limit), count: all.length };
		},

		/**
		 * `resolve_match_dispute` after the body passed schema validation. Anyone who may not settle
		 * the match gets the unknown-code 404, then a match that is not disputed is a 409.
		 */
		resolveDispute(email: string, code: string, outcome: 'confirmed' | 'voided'): ChangeResult {
			const match = this.matchByCode(code);
			if (!match || !this.maySettle(email, match)) return { ok: false, kind: 'not_found' };
			if (match.status !== 'disputed') return { ok: false, kind: 'conflict' };
			match.status = outcome;
			match.settledDispute = true;
			endDisputedPeriod(match);
			delete match.hold;
			return { ok: true, match };
		},

		/**
		 * `correct_disputed_match` after the body passed schema validation. As `resolveDispute`, and
		 * every Club the match names must have consented to the organizer (a 404 without it). The
		 * disputed match is voided and the correction is created confirmed.
		 */
		correctDisputedMatch(email: string, code: string, body: MatchCreateIn): CorrectResult {
			const old = this.matchByCode(code);
			if (!old || !this.maySettle(email, old)) return { ok: false, kind: 'not_found' };
			if (old.status !== 'disputed') return { ok: false, kind: 'conflict' };
			if (!clubConsented(old)) return { ok: false, kind: 'not_found' };
			return replaceMatch(old, body, email, null, true);
		},

		// Disputing an organizer's void, and settling that dispute (backend ADR 0131, backend#586)

		/**
		 * `settles_void_dispute`: `maySettle`, for an organizer out of its trial and a match not
		 * recorded during it. The member who voided the match may settle it.
		 */
		maySettleVoid(email: string, match: MockMatch): boolean {
			const membership = accountByEmail(email)?.organizers?.find(
				(m) => looseCode(m.organizer) === looseCode(match.event?.organizer ?? '')
			);
			return !match.trial && !membership?.in_trial && this.maySettle(email, match);
		},

		/**
		 * `workflow.dispute_void`: for a player of the match, else the unknown-code 404. Only the
		 * organizer's own void, until a dispute of it was settled or ended, and for 30 days (409). A
		 * repeat, also after they withdrew, changes nothing. The dispute that opens the case tells the
		 * members who may settle it and the players who have not disputed.
		 */
		disputeVoid(email: string, code: string): ChangeResult {
			const match = this.matchForParticipant(email, code);
			const own = playerOfAccount(email);
			if (!match || !own) return { ok: false, kind: 'not_found' };
			const voidedAt = disputableVoid(match);
			if (!voidedAt || voidDisputeResult(match) !== null) return { ok: false, kind: 'conflict' };
			const rows = (match.voidDisputes ??= []);
			if (rows.some((d) => d.player === own.code)) return { ok: true, match };
			if (utcDayAfter(new Date(), 0) > utcDayAfter(voidedAt, VOID_DISPUTE_WINDOW_DAYS)) {
				return { ok: false, kind: 'conflict' };
			}
			const opens = openVoidDisputes(match).length === 0;
			rows.push({ player: own.code, openedAt: new Date().toISOString(), outcome: null });
			if (opens) {
				for (const { email: member } of state.accounts) {
					if (this.maySettleVoid(member, match)) {
						this.notify(member, 'match_void_disputed', match.code);
					}
				}
				const quiet = [...match.teamA, ...match.teamB].filter(
					(c) => !rows.some((d) => d.player === c)
				);
				this.notifyPlayers(quiet, 'match_void_disputed', match.code);
			}
			return { ok: true, match };
		},

		/**
		 * `workflow.withdraw_void_dispute`: closes the player's own dispute only. A repeat changes
		 * nothing. With none, or one that ended, it is a 409.
		 */
		withdrawVoidDispute(email: string, code: string): ChangeResult {
			const match = this.matchForParticipant(email, code);
			const own = playerOfAccount(email);
			if (!match || !own) return { ok: false, kind: 'not_found' };
			const row = match.voidDisputes?.find((d) => d.player === own.code);
			if (!row || (row.outcome !== null && row.outcome !== 'withdrawn')) {
				return { ok: false, kind: 'conflict' };
			}
			row.outcome = 'withdrawn';
			return { ok: true, match };
		},

		/** `list_my_void_disputes`: matches the player played in whose void is disputed, whoever did. */
		listMyVoidDisputes(
			email: string,
			limit: number,
			offset: number
		): { items: MockMatch[]; count: number } {
			const own = playerOfAccount(email);
			if (!own) return { items: [], count: 0 };
			const all = state.matches
				.filter((m) => [...m.teamA, ...m.teamB].includes(own.code))
				.filter((m) => openVoidDisputes(m).length > 0)
				.sort(newestFirst);
			return { items: all.slice(offset, offset + limit), count: all.length };
		},

		/** `list_organizer_void_disputes`: the disputed voids the account may settle. */
		listOrganizerVoidDisputes(
			email: string,
			limit: number,
			offset: number
		): { items: MockMatch[]; count: number } {
			const all = state.matches
				.filter((m) => openVoidDisputes(m).length > 0 && this.maySettleVoid(email, m))
				.sort(newestFirst);
			return { items: all.slice(offset, offset + limit), count: all.length };
		},

		/**
		 * `resolve_void_dispute` after the body passed schema validation. Anyone who may not settle it
		 * gets the unknown-code 404, then a void with no open dispute is a 409. Keeping the void tells
		 * the players whose dispute was open. A restore records the same match again, by today's rules.
		 */
		resolveVoidDispute(
			email: string,
			code: string,
			outcome: Schemas['VoidResolution']
		): OrganizerChangeResult {
			const match = this.matchByCode(code);
			if (!match || !this.maySettleVoid(email, match)) return { ok: false, kind: 'not_found' };
			if (outcome === 'upheld') {
				const open = openVoidDisputes(match);
				if (open.length === 0) return { ok: false, kind: 'conflict' };
				closeVoidDisputes(match, 'upheld');
				this.notifyPlayers(
					open.map((d) => d.player),
					'match_voided',
					match.code
				);
				return { ok: true, match, created: false };
			}
			const settled = this.settleVoidWith(email, match, 'restored', {
				format: match.format,
				played_on: match.playedOn,
				team_a: match.teamA,
				team_b: match.teamB,
				games: match.games.map((g) => ({ team_a: g.a, team_b: g.b })),
				best_of: match.bestOf
			});
			if (settled.ok || settled.kind !== 'validation') return settled;
			// `_on_recorded_match`: the request has none of the match's fields, so they go under `match`.
			const issues = settled.issues.map((issue) => ({
				...issue,
				field: issue.field === 'match' ? 'match' : `match.${issue.field.replace(/^body\./, '')}`
			}));
			return { ...settled, issues };
		},

		/**
		 * `correct_disputed_void` after the body passed schema validation. The teams may differ from
		 * the voided match's. It may keep that match's own inactive players.
		 */
		correctDisputedVoid(email: string, code: string, body: MatchCreateIn): OrganizerChangeResult {
			const match = this.matchByCode(code);
			if (!match || !this.maySettleVoid(email, match)) return { ok: false, kind: 'not_found' };
			const before = [...match.teamA, ...match.teamB];
			const unknown = unknownPlayers(body, (c) => isActivePlayer(c) || before.includes(c));
			if (unknown.length > 0) return { ok: false, kind: 'validation', issues: unknown };
			return this.settleVoidWith(email, match, 'corrected', body);
		},

		/**
		 * `_settle_void_with_match`: the new confirmed match that ends the dispute. In the backend's
		 * order: a member among the new players and a Club without consent are a 404, no open dispute a
		 * 409, then the score rules (422) and an exact copy (409). The voided match stays as it is, and
		 * a refusal leaves the dispute open.
		 */
		settleVoidWith(
			email: string,
			old: MockMatch,
			outcome: 'restored' | 'corrected',
			body: MatchCreateIn
		): OrganizerChangeResult {
			const own = playerOfAccount(email)?.code;
			const sent = [...body.team_a, ...body.team_b].map((raw) => normalizePlayer(raw) as string);
			if ((own !== undefined && sent.includes(own)) || !clubConsented(old)) {
				return { ok: false, kind: 'not_found' };
			}
			if (openVoidDisputes(old).length === 0) return { ok: false, kind: 'conflict' };
			const event = state.events.find((e) => e.code === old.event?.code);
			const checked = checkMatch(body, earliestCorrection(old, body.played_on), old, event);
			if (!checked.ok) return { ok: false, kind: 'validation', issues: checked.issues };
			const repeated = repeatedMatch(checked.fields);
			if (repeated) {
				return { ok: false, kind: 'duplicate', existing: this.visibleCode(email, repeated) };
			}
			const match: MockMatch = {
				...checked.fields,
				code: buildCode('match', counterCode(nextCounter(), 11, 'EVR')),
				status: 'confirmed',
				submittedBy: email,
				seq: nextSeq(),
				createdAt: new Date().toISOString(),
				decisions: [],
				corrects: old.code,
				...(old.event ? { event: { ...old.event } } : {}),
				...(old.club ? { club: { ...old.club } } : {})
			};
			state.matches.push(match);
			closeVoidDisputes(old, outcome);
			this.notifyPlayers(sent, 'match_recorded', match.code);
			const leftOut = [...old.teamA, ...old.teamB].filter((c) => !sent.includes(c));
			this.notifyPlayers(leftOut, 'match_voided', old.code);
			return { ok: true, match, created: true };
		},

		// An Event's matches, for its organizer (backend ADR 0126 and 0130)

		/** `list_event_matches`: every match of the Event, newest first. Undefined for a 404. */
		listEventMatches(
			email: string,
			code: string,
			limit: number,
			offset: number
		): { items: MockMatch[]; count: number } | undefined {
			const event = this.managedEvent(email, code);
			if (!event) return undefined;
			const all = state.matches.filter((m) => m.event?.code === event.code).sort(newestFirst);
			return { items: all.slice(offset, offset + limit), count: all.length };
		},

		/** A match as `list_event_matches` sends it: `matchOut` plus the file that recorded it. */
		eventMatchOut(match: MockMatch, viewerEmail: string): Schemas['EventMatchOut'] {
			return { ...this.matchOut(match, viewerEmail), results_file: match.resultsFile ?? null };
		},

		/**
		 * `organizer_change_refusal`: who may not change the Event's matches (404), then the trial of
		 * the organizer or of the match, then the 30 days (UTC). A match with a dispute, open or
		 * settled, is a 404 for a member who plays in a version of it or is among `newPlayers`.
		 */
		organizerRefusal(
			email: string,
			event: MockEvent | undefined,
			match?: MockMatch,
			newPlayers: readonly string[] = []
		): OrganizerRefusal | null {
			if (!event || !this.managedEvent(email, event.code)) return 'not_found';
			if (match) {
				const own = playerOfAccount(email)?.code;
				const plays =
					playsInVersions(email, match) || (own !== undefined && newPlayers.includes(own));
				const disputed =
					match.status === 'disputed' || versionsOf(match).some((v) => v.settledDispute);
				if (plays && disputed) return 'not_found';
			}
			const membership = accountByEmail(email)?.organizers?.find(
				(m) => m.organizer === event.organizer
			);
			if (match?.trial || membership?.in_trial) return 'organizer_trial';
			const lastDay = new Date(`${event.endDate}T00:00:00Z`);
			lastDay.setUTCDate(lastDay.getUTCDate() + ORGANIZER_CHANGE_WINDOW_DAYS);
			const today = new Date().toISOString().slice(0, 10);
			return today > lastDay.toISOString().slice(0, 10) ? 'change_window_closed' : null;
		},

		/** The code of a repeated match, for an account that submitted it or plays in it. */
		visibleCode(email: string, match: MockMatch): string | null {
			const own = playerOfAccount(email)?.code;
			const plays = own !== undefined && [...match.teamA, ...match.teamB].includes(own);
			return plays || match.submittedBy === email ? match.code : null;
		},

		/** Tell each player of `codes` with an active account, as the backend's notices do. */
		notifyPlayers(
			codes: readonly string[],
			kind: 'match_recorded' | 'match_voided' | 'match_void_disputed',
			match: string
		): void {
			for (const code of codes.filter(isActivePlayer)) {
				this.notify(playerByCode(code)!.accountEmail!, kind, match);
			}
		},

		/** `create_event_match`, after the body passed schema validation. */
		addEventMatch(email: string, code: string, body: MatchCreateIn): OrganizerChangeResult {
			if (!this.steppedUp()) return { ok: false, kind: 'reauthenticate' };
			const event = this.managedEvent(email, code);
			const refused = this.organizerRefusal(email, event);
			if (!event || refused) return { ok: false, kind: refused ?? 'not_found' };
			const unknown = unknownPlayers(body, isActivePlayer);
			if (unknown.length > 0) return { ok: false, kind: 'validation', issues: unknown };
			const checked = checkMatch(body, earliestPlayedOn(), undefined, event);
			if (!checked.ok) return { ok: false, kind: 'validation', issues: checked.issues };

			const repeated = repeatedMatch(checked.fields);
			if (repeated) {
				if (repeated.status === 'confirmed' && repeated.confirmedBy === email) {
					return { ok: true, match: repeated, created: false };
				}
				const ownDispute =
					playsInVersions(email, repeated) && versionsOf(repeated).some((v) => v.settledDispute);
				if (repeated.status !== 'pending' || repeated.trial || ownDispute) {
					return { ok: false, kind: 'duplicate', existing: this.visibleCode(email, repeated) };
				}
				// It stays as it was recorded: a player's own report gets no Event.
				repeated.status = 'confirmed';
				repeated.confirmedBy = email;
				const players = [...repeated.teamA, ...repeated.teamB];
				this.notifyPlayers(players, 'match_recorded', repeated.code);
				return { ok: true, match: repeated, created: false };
			}

			const match: MockMatch = {
				...checked.fields,
				...eventPlace(event),
				code: buildCode('match', counterCode(nextCounter(), 11, 'EVT')),
				status: 'confirmed',
				submittedBy: email,
				seq: nextSeq(),
				createdAt: new Date().toISOString(),
				decisions: []
			};
			state.matches.push(match);
			event.hasMatches = true;
			this.notifyPlayers([...match.teamA, ...match.teamB], 'match_recorded', match.code);
			return { ok: true, match, created: true };
		},

		/**
		 * `correct_event_match`, after the body passed schema validation. The match may keep its own
		 * inactive players. The correction stays pending when the match was, else it is confirmed.
		 * Nothing changes on a refusal.
		 */
		correctEventMatch(
			email: string,
			code: string | null,
			body: MatchCreateIn
		): OrganizerChangeResult {
			if (!this.steppedUp()) return { ok: false, kind: 'reauthenticate' };
			const old = code === null ? undefined : this.matchByCode(code);
			const event = state.events.find((e) => e.code === old?.event?.code);
			const refused = this.organizerRefusal(email, event, old);
			if (!old || !event || refused) return { ok: false, kind: refused ?? 'not_found' };
			if (old.status === 'voided') return { ok: false, kind: 'conflict' };
			const before = [...old.teamA, ...old.teamB];
			const unknown = unknownPlayers(body, (c) => isActivePlayer(c) || before.includes(c));
			if (unknown.length > 0) return { ok: false, kind: 'validation', issues: unknown };
			const sent = [...body.team_a, ...body.team_b].map((raw) => normalizePlayer(raw) as string);
			const joins = this.organizerRefusal(email, event, old, sent);
			if (joins) return { ok: false, kind: joins };
			const checked = checkMatch(body, earliestCorrection(old, body.played_on), old, event);
			if (!checked.ok) return { ok: false, kind: 'validation', issues: checked.issues };
			const repeated = repeatedMatch(checked.fields, old);
			if (repeated) {
				return { ok: false, kind: 'duplicate', existing: this.visibleCode(email, repeated) };
			}

			const status = old.status === 'pending' ? 'pending' : 'confirmed';
			voidStored(old);
			const match: MockMatch = {
				...checked.fields,
				code: buildCode('match', counterCode(nextCounter(), 11, 'EVF')),
				status,
				submittedBy: email,
				seq: nextSeq(),
				createdAt: new Date().toISOString(),
				decisions: [],
				corrects: old.code,
				...(old.event ? { event: { ...old.event } } : {}),
				...(old.club ? { club: { ...old.club } } : {})
			};
			state.matches.push(match);
			if (status === 'confirmed') this.notifyPlayers(sent, 'match_recorded', match.code);
			const leftOut = before.filter((c) => !sent.includes(c));
			this.notifyPlayers(leftOut, 'match_voided', old.code);
			return { ok: true, match, created: true };
		},

		/** `void_event_match`, after the reason passed schema validation. */
		voidEventMatch(email: string, code: string | null): OrganizerChangeResult {
			if (!this.steppedUp()) return { ok: false, kind: 'reauthenticate' };
			const match = code === null ? undefined : this.matchByCode(code);
			const event = state.events.find((e) => e.code === match?.event?.code);
			const refused = this.organizerRefusal(email, event, match);
			if (!match || refused) return { ok: false, kind: refused ?? 'not_found' };
			if (match.status === 'voided') return { ok: false, kind: 'conflict' };
			// A void that settles the players' dispute is final: it can't be disputed.
			if (match.status !== 'disputed') match.organizerVoidedAt = new Date().toISOString();
			voidStored(match);
			this.notifyPlayers([...match.teamA, ...match.teamB], 'match_voided', match.code);
			return { ok: true, match, created: false };
		},

		/** Whether a code is a well-formed player code (a malformed one is a 404 in the API). */
		parsePlayerCode,

		// Organizer reports (`report_organizer`, backend#271)

		/**
		 * Count a report request of the account and say whether it is over the day's limit. Every
		 * request counts, refused or not, as ninja's throttle counts them.
		 */
		organizerReportThrottled(email: string): boolean {
			const counts = (state.organizerReportRequests ??= {});
			counts[email] = (counts[email] ?? 0) + 1;
			return counts[email] > ORGANIZER_REPORTS_A_DAY;
		},

		/**
		 * A report of a verified organizer, by an account with a player. An unknown or unverified
		 * organizer and an account with no player are the same 404. A second report while the
		 * account's first on that organizer is open is a 409. Mock reports never close.
		 */
		reportOrganizer(
			email: string,
			code: string,
			reason: Schemas['OrganizerReportReason']
		): OrganizerReportResult {
			const organizer = ORGANIZERS.find((o) => looseCode(o.code) === looseCode(code));
			if (!organizer?.verified || !playerOfAccount(email)) return { ok: false, kind: 'not_found' };
			const reports = (state.organizerReports ??= []);
			if (reports.some((r) => r.email === email && r.organizer === organizer.code)) {
				return { ok: false, kind: 'conflict' };
			}
			const report = {
				email,
				organizer: organizer.code,
				reason,
				createdAt: new Date().toISOString()
			};
			reports.push(report);
			return { ok: true, report };
		},

		// Profile pictures (backend ADR 0107)

		/**
		 * Count a picture upload of the account and say whether it is over the day's limit. Every
		 * request counts, refused or not, as ninja's throttle counts them.
		 */
		pictureUploadThrottled(email: string): boolean {
			return overDailyLimit((state.pictureUploadRequests ??= {}), email, PICTURE_UPLOADS_A_DAY);
		},

		/** Count a picture report of the account and say whether it is over the day's limit. */
		pictureReportThrottled(email: string): boolean {
			return overDailyLimit((state.pictureReportRequests ??= {}), email, PICTURE_REPORTS_A_DAY);
		},

		/**
		 * `upload_my_player_picture`: a new made-up picture with a new version, replacing any, so
		 * the old URLs answer 404. 404 with no player, 403 while the player may not upload, 413
		 * for a file over 5 MiB and 422 for a file that is not a JPEG, PNG or WebP. The mock keeps
		 * nothing of the file: it draws its own picture.
		 */
		uploadPicture(email: string, file: { size: number; type: string }): PictureUploadResult {
			const player = playerOfAccount(email);
			if (!player) return { ok: false, kind: 'not_found' };
			if (!pictureUploadAllowed(player)) return { ok: false, kind: 'forbidden' };
			if (file.size > PICTURE_MAX_BYTES) return { ok: false, kind: 'too_large' };
			if (!PICTURE_TYPES.includes(file.type)) return { ok: false, kind: 'invalid' };
			player.picture = { version: `m${nextCounter()}` };
			return { ok: true, player };
		},

		/** `delete_my_player_picture`: false with no player (a 404), else true, picture or not. */
		removePicture(email: string): boolean {
			const player = playerOfAccount(email);
			if (!player) return false;
			player.picture = null;
			return true;
		},

		/**
		 * `get_player_picture`: the made-up SVG of the current version in one size, or undefined
		 * (a 404) for an unknown player, another version, a size the backend does not keep, and a
		 * picture hidden from the viewer.
		 */
		pictureImage(
			code: string,
			version: string,
			size: string,
			viewerEmail: string
		): string | undefined {
			const player = playerByCode(code);
			if (!player?.picture || player.picture.version !== version) return undefined;
			if (!PICTURE_SIZES.includes(size as PictureSize)) return undefined;
			if (!pictureShownTo(player, accountByEmail(viewerEmail))) return undefined;
			return pictureSvg(player.code, version, size as PictureSize);
		},

		/**
		 * `report_player_picture`: a report of a picture the account sees now, by an account with a
		 * player. An unknown player, no picture, a hidden picture, the account's own picture and an
		 * account with no player are the same 404. A second report while the account's first on
		 * that player is open is a 409.
		 */
		reportPicture(
			email: string,
			code: string,
			reason: Schemas['PictureReportReason']
		): PictureReportResult {
			const player = playerByCode(code);
			const reporter = playerOfAccount(email);
			if (!player || !reporter || reporter.code === player.code) {
				return { ok: false, kind: 'not_found' };
			}
			if (!pictureShownTo(player, accountByEmail(email))) return { ok: false, kind: 'not_found' };
			const reports = (state.pictureReports ??= []);
			if (reports.some((r) => r.email === email && r.player === player.code)) {
				return { ok: false, kind: 'conflict' };
			}
			const report = { email, player: player.code, reason, createdAt: new Date().toISOString() };
			reports.push(report);
			return { ok: true, report };
		},

		// Organizer self-service (`create_organizer`, backend ADR 0054)

		/**
		 * A new, unverified organizer with the account as its only admin, after the body passed the
		 * schema. 403 for an account whose login address is not verified, 409 once it is an admin of
		 * `ORGANIZER_CREATE_LIMIT` organizers. No two-factor needed. The code is made up.
		 */
		createOrganizer(email: string, name: string): OrganizerCreateResult {
			const account = accountByEmail(email);
			if (!account?.verified) return { ok: false, kind: 'unverified' };
			const admin = (account.organizers ?? []).filter((m) => m.role === 'admin').length;
			if (admin >= ORGANIZER_CREATE_LIMIT) return { ok: false, kind: 'conflict' };
			const count = (state.organizerCounter = (state.organizerCounter ?? 0) + 1);
			const membership: FixtureMembership = {
				organizer: `G-MOCK-${String(count).padStart(4, '0')}`,
				name: name.trim(),
				role: 'admin',
				verified: false,
				verification_requested: false,
				in_trial: false,
				listed: false,
				trial: null
			};
			(account.organizers ??= []).push(membership);
			return { ok: true, membership: structuredClone(membership) };
		},

		// Organizer verification requests (backend ADR 0054, ADR 0064)

		/** Club profile for `get_club`: any signed-in account, 404 for an unknown code. */
		club(code: string) {
			const wanted = looseCode(code);
			const found = CLUBS.find((c) => looseCode(c.code) === wanted);
			return found
				? { club: found.code, name: found.name, city: found.city, region: found.region }
				: null;
		},

		/**
		 * The verification operations' guard: an account without two-factor gets `mfa_required`,
		 * then anyone but an admin member, and an admin on the new member hold, gets 404. Gives the
		 * organizer's stored code.
		 */
		verificationAdmin(
			email: string,
			organizer: string
		): VerificationResult<{ organizer: string; verified: boolean }> {
			const account = accountByEmail(email);
			if (!account || !hasMfa(account)) return { ok: false, kind: 'mfa_required' };
			const membership = membershipOf(account, organizer);
			if (!membership || !actsAsAdmin(account, membership.organizer)) {
				return { ok: false, kind: 'not_found' };
			}
			return {
				ok: true,
				value: { organizer: membership.organizer, verified: membership.verified }
			};
		},

		verificationRequestOf(organizer: string): MockVerificationRequest | undefined {
			const all = (state.verificationRequests ??= Object.fromEntries(
				ORGANIZERS.filter((o) => o.request).map((o) => [
					o.code,
					{
						...structuredClone(o.request as FixtureVerificationRequest),
						website: (o.request as FixtureVerificationRequest).domainCheck !== 'not_run',
						running: 0,
						runs: 0
					}
				])
			));
			return all[organizer];
		},

		/** The request as `OrganizerVerificationChecksOut` shows it. A read lets running checks report. */
		verificationChecksOut(organizer: string, request: MockVerificationRequest) {
			if (request.running > 0) {
				request.running -= 1;
				if (request.running === 0) {
					const at = new Date().toISOString();
					request.listingCheck = 'passed';
					request.listingsCheckedAt = at;
					if (request.website) {
						request.domainCheck = 'failed';
						request.domainCheckedAt = at;
					}
				}
			}
			const out: OrganizerVerificationChecksOut = {
				created_at: request.createdAt,
				dns_record_name: '_open-verification',
				domain_check: request.domainCheck,
				domain_checked_at: request.domainCheckedAt,
				domain_token: request.domainToken,
				expected_value: `open-verification=${request.domainToken}`,
				form: request.form ?? {
					attests_honest_results: true,
					attests_no_players_under_13: true,
					attests_void_and_unverify: true,
					clubs: [],
					event_links: ['https://example.org/events'],
					events_per_month: 4,
					matches_per_month: 40,
					note: 'A made-up request for the mock backend.',
					platform_name: 'Example League',
					submission_method: 'csv',
					website: 'https://example.org'
				},
				has_website: request.website,
				website_host: request.website ? (request.websiteHost ?? 'example.org') : null,
				listing_check: request.listingCheck,
				listings_checked_at: request.listingsCheckedAt,
				organizer,
				question: request.question
					? {
							answer_by: request.question.answerBy,
							asked_at: request.question.askedAt,
							note: request.question.note
						}
					: null,
				well_known_path: '/.well-known/open-verification.txt'
			};
			return out;
		},

		/** `request_organizer_verification` after the guard: 409 when verified or already open. */
		createVerificationRequest(
			email: string,
			organizer: string,
			body: OrganizerVerificationRequestIn
		): VerificationResult<{ organizer: string; created_at: string }> {
			const admin = this.verificationAdmin(email, organizer);
			if (!admin.ok) return admin;
			const { organizer: code, verified } = admin.value;
			if (verified || this.verificationRequestOf(code)) return { ok: false, kind: 'conflict' };
			if ((body.clubs ?? []).some((c) => !this.club(c))) return { ok: false, kind: 'validation' };
			const createdAt = new Date().toISOString();
			const hasWebsite = Boolean(body.website);
			const request: MockVerificationRequest = {
				createdAt,
				domainToken: `${(state.counter += 1).toString(36).padStart(6, '0')}Q2xL7vNc3RkT9w`,
				website: hasWebsite,
				websiteHost: hasWebsite ? 'example.org' : null,
				form: {
					attests_honest_results: body.attests_honest_results,
					attests_no_players_under_13: body.attests_no_players_under_13,
					attests_void_and_unverify: body.attests_void_and_unverify,
					clubs: body.clubs ?? [],
					event_links: body.event_links,
					events_per_month: body.events_per_month,
					matches_per_month: body.matches_per_month,
					note: body.note,
					platform_name: body.platform_name,
					submission_method: body.submission_method,
					website: body.website ?? ''
				},
				domainCheck: 'not_run',
				domainCheckedAt: null,
				listingCheck: 'not_run',
				listingsCheckedAt: null,
				question: null,
				running: 2,
				runs: 0
			};
			(state.verificationRequests ??= {})[code] = request;
			const membership = accountByEmail(email)?.organizers?.find((m) => m.organizer === code);
			if (membership) membership.verification_requested = true;
			return { ok: true, value: { organizer: code, created_at: createdAt } };
		},

		/** `check_organizer_verification_request`: the runs are limited per organizer. */
		runVerificationChecks(
			email: string,
			organizer: string
		): VerificationResult<{ organizer: string }> {
			const admin = this.verificationAdmin(email, organizer);
			if (!admin.ok) return admin;
			const request = this.verificationRequestOf(admin.value.organizer);
			if (!request) return { ok: false, kind: 'not_found' };
			if (request.runs >= VERIFICATION_RUNS_PER_HOUR) return { ok: false, kind: 'throttled' };
			request.runs += 1;
			this.restartChecks(request);
			return { ok: true, value: { organizer: admin.value.organizer } };
		},

		restartChecks(request: MockVerificationRequest) {
			request.domainCheck = 'not_run';
			request.domainCheckedAt = null;
			request.listingCheck = 'not_run';
			request.listingsCheckedAt = null;
			request.running = 2;
		},

		/** `update_organizer_verification_request`: only while a question is open. Any update answers it. */
		answerVerificationQuestion(
			email: string,
			organizer: string,
			body: OrganizerVerificationRequestIn
		): VerificationResult<{ organizer: string }> {
			const admin = this.verificationAdmin(email, organizer);
			if (!admin.ok) return admin;
			const request = this.verificationRequestOf(admin.value.organizer);
			if (!request) return { ok: false, kind: 'not_found' };
			if (!request.question) return { ok: false, kind: 'conflict' };
			if ((body.clubs ?? []).some((c) => !this.club(c))) return { ok: false, kind: 'validation' };
			if (request.runs >= VERIFICATION_RUNS_PER_HOUR) return { ok: false, kind: 'throttled' };
			request.runs += 1;
			request.question = null;
			request.website = Boolean(body.website);
			this.restartChecks(request);
			return { ok: true, value: { organizer: admin.value.organizer } };
		},

		// An organizer's platforms (`apps/partners/organizer_api.py`, backend ADR 0118)

		applicationGrants(): FixtureApplicationGrant[] {
			return (state.applicationGrants ??= structuredClone([...APPLICATION_GRANTS]));
		},

		/**
		 * `list_organizer_partner_applications`, after the two-factor check: what the organizer owns,
		 * then what it granted, each by client ID, whatever the status. For a member in either role
		 * who is not on the new member hold. Null is a 404.
		 */
		organizerPlatforms(email: string, organizer: string): OrganizerApplicationOut[] | null {
			const account = accountByEmail(email);
			const membership = membershipOf(account, organizer);
			if (!membership || onHold(account, membership.organizer)) return null;
			const code = membership.organizer;
			const platforms = [...PLATFORMS].sort((a, b) => (a.clientId < b.clientId ? -1 : 1));
			const owned = platforms
				.filter((platform) => platform.owner === code)
				.map((platform) => ({
					application: platform.clientId,
					name: platform.name,
					relation: 'owner' as const,
					status: platform.status,
					granted_at: null
				}));
			const granted = platforms.flatMap((platform) =>
				this.applicationGrants()
					.filter((grant) => grant.organizer === code && grant.clientId === platform.clientId)
					.map((grant) => ({
						application: platform.clientId,
						name: platform.name,
						relation: 'grant' as const,
						status: platform.status,
						granted_at: grant.grantedAt
					}))
			);
			return [...owned, ...granted];
		},

		/**
		 * `grant_organizer_application`, after the two-factor checks: an admin of a verified organizer
		 * only, then 409 for one it owns or granted, then one refusal for any that can't be granted.
		 */
		grantPlatform(email: string, organizer: string, clientId: string): PlatformGrantResult {
			const admin = this.verificationAdmin(email, organizer);
			if (!admin.ok || !admin.value.verified) return { ok: false, kind: 'not_found' };
			const code = admin.value.organizer;
			const platform = PLATFORMS.find((p) => p.clientId === clientId);
			if (!platform) return { ok: false, kind: 'unknown' };
			const rows = this.organizerPlatforms(email, code) ?? [];
			if (rows.some((row) => row.application === clientId)) {
				return { ok: false, kind: 'already_granted' };
			}
			if (platform.status !== 'active') return { ok: false, kind: 'unknown' };
			const grantedAt = new Date().toISOString();
			this.applicationGrants().push({ organizer: code, clientId, grantedAt });
			return {
				ok: true,
				row: {
					application: clientId,
					name: platform.name,
					relation: 'grant',
					status: platform.status,
					granted_at: grantedAt
				}
			};
		},

		/** `remove_organizer_application_grant`: an admin, verified or not. False is a 404. */
		removePlatform(email: string, organizer: string, clientId: string): boolean {
			const admin = this.verificationAdmin(email, organizer);
			if (!admin.ok) return false;
			const rows = this.applicationGrants();
			const kept = rows.filter(
				(grant) => grant.organizer !== admin.value.organizer || grant.clientId !== clientId
			);
			state.applicationGrants = kept;
			return kept.length < rows.length;
		},

		// An organizer's name, members and invites (backend ADR 0054 and 0057)

		/** `update_organizer`, after the schema and two-factor checks. */
		renameOrganizer(email: string, organizer: string, name: string): OrganizerRenameResult {
			const admin = this.verificationAdmin(email, organizer);
			if (!admin.ok) return { ok: false, kind: 'not_found' };
			const { organizer: code, verified } = admin.value;
			if (verified) return { ok: false, kind: 'name_locked' };
			for (const account of state.accounts) {
				const membership = membershipOf(account, code);
				if (membership) membership.name = name.trim();
			}
			const own = membershipOf(accountByEmail(email), code) as FixtureMembership;
			return { ok: true, membership: structuredClone(own) };
		},

		/** `list_organizer_members`: admins first, then by player code, no player last. Null: 404. */
		organizerMembers(email: string, organizer: string): OrganizerMemberOut[] | null {
			const admin = this.verificationAdmin(email, organizer);
			if (!admin.ok) return null;
			return state.accounts
				.flatMap((account) => {
					const membership = membershipOf(account, admin.value.organizer);
					return membership ? [memberOut(account, membership.role, email)] : [];
				})
				.sort((a, b) => {
					if (a.role !== b.role) return a.role === 'admin' ? -1 : 1;
					if (a.player === null || b.player === null) {
						return Number(a.player === null) - Number(b.player === null);
					}
					return a.player < b.player ? -1 : 1;
				});
		},

		/** Count an invite request and say whether it is past the account's limit of a day. */
		organizerInviteThrottled(email: string): boolean {
			const counts = (state.organizerInviteRequests ??= {});
			counts[email] = (counts[email] ?? 0) + 1;
			return counts[email] > ORGANIZER_INVITES_A_DAY;
		},

		/**
		 * `invite_organizer_member`, after the schema and two-factor checks. A member's address gets
		 * no email, and the answer never says so. An invite replaces the open one to its address.
		 */
		inviteMember(
			email: string,
			organizer: string,
			to: string,
			role: MemberRole
		): OrganizerInviteResult {
			const admin = this.verificationAdmin(email, organizer);
			if (!admin.ok) return { ok: false, kind: 'not_found' };
			const code = admin.value.organizer;
			const address = normalizeEmail(to);
			const open = (state.organizerInvites ?? []).filter(
				(invite) => Date.parse(invite.expiresAt) > Date.now()
			);
			const ours = open.filter((invite) => invite.organizer === code);
			const earlier = ours.find((invite) => invite.email === address);
			if (!earlier && ours.length >= ORGANIZER_OPEN_INVITES_LIMIT) {
				return { ok: false, kind: 'open_invites_limit' };
			}
			if (membershipOf(accountByEmail(address), code)) return { ok: true };
			const key = `mock-invite-${nextCounter()}`.padEnd(43, '0');
			state.organizerInvites = [
				...open.filter((invite) => invite !== earlier),
				{
					organizer: code,
					email: address,
					role,
					key,
					invitedBy: email,
					expiresAt: new Date(Date.now() + ORGANIZER_INVITE_DAYS * 24 * HOUR_MS).toISOString()
				}
			];
			state.outbox.push({ kind: 'organizer_invite', to: address, key });
			return { ok: true };
		},

		/** `change_organizer_member_role`, after the schema and two-factor checks. */
		changeMemberRole(
			email: string,
			organizer: string,
			playerCode: string,
			role: MemberRole
		): OrganizerMemberResult {
			const admin = this.verificationAdmin(email, organizer);
			if (!admin.ok) return { ok: false, kind: 'not_found' };
			const code = admin.value.organizer;
			const target = memberByPlayer(code, playerCode);
			const membership = membershipOf(target, code);
			if (!target || !membership) return { ok: false, kind: 'not_found' };
			const demoted = membership.role === 'admin' && role !== 'admin';
			if (demoted && !keepsAnAdmin(code, target)) return { ok: false, kind: 'last_admin' };
			if (role === 'admin' && membership.role !== 'admin' && !(target.active && target.verified)) {
				return { ok: false, kind: 'admin_account_refused' };
			}
			if (demoted) deleteSentInvites(code, target.email);
			membership.role = role;
			return { ok: true, row: memberOut(target, role, email) };
		},

		/** `remove_organizer_member`, after the two-factor checks: the row as it was, or why not. */
		removeMember(email: string, organizer: string, playerCode: string): OrganizerMemberResult {
			const admin = this.verificationAdmin(email, organizer);
			if (!admin.ok) return { ok: false, kind: 'not_found' };
			const code = admin.value.organizer;
			const target = memberByPlayer(code, playerCode);
			const membership = membershipOf(target, code);
			if (!target || !membership) return { ok: false, kind: 'not_found' };
			if (membership.role === 'admin' && !keepsAnAdmin(code, target)) {
				return { ok: false, kind: 'last_admin' };
			}
			const row = memberOut(target, membership.role, email);
			deleteSentInvites(code, target.email);
			this.removeMembership(target.email, code);
			return { ok: true, row };
		},

		/**
		 * `accept_organizer_invite`: one 404 for every cause. A member's own invite is used up. A new
		 * member of a verified organizer starts on hold, and no answer says so.
		 */
		acceptInvite(email: string, key: string): OrganizerInviteAcceptResult {
			const account = accountByEmail(email);
			const invites = state.organizerInvites ?? [];
			const invite =
				key.length > 0 && key.length <= INVITE_KEY_MAX_LENGTH
					? invites.find((i) => i.key === key && Date.parse(i.expiresAt) > Date.now())
					: undefined;
			const sender = invite && accountByEmail(invite.invitedBy);
			const given = invite && membershipOf(sender, invite.organizer);
			if (
				!invite ||
				!given ||
				invite.email !== email ||
				!account?.verified ||
				!actsAsAdmin(sender, invite.organizer) ||
				!playerOfAccount(email)
			) {
				return { ok: false, kind: 'not_found' };
			}
			state.organizerInvites = invites.filter((i) => i !== invite);
			if (membershipOf(account, invite.organizer)) return { ok: false, kind: 'already_member' };
			const membership: FixtureMembership = {
				...structuredClone(given),
				role: invite.role
			};
			(account.organizers ??= []).push(membership);
			if (membership.verified) {
				(account.organizerHolds ??= {})[membership.organizer] = new Date(
					Date.now() + NEW_MEMBER_HOLD_HOURS * HOUR_MS
				).toISOString();
			}
			return { ok: true, membership: structuredClone(membership) };
		},

		// Organizer Events (`apps/events/api.py`)

		/** Newest start date first, then the newest created, over every organizer the account is in. */
		organizerEvents(email: string): MockEvent[] {
			const mine = new Set(accountByEmail(email)?.organizers?.map((m) => m.organizer) ?? []);
			return state.events
				.filter((e) => mine.has(e.organizer))
				.sort((a, b) => b.startDate.localeCompare(a.startDate) || b.seq - a.seq);
		},

		/**
		 * `can_manage_events`: a member (either role) of the organizer while it is verified, not on
		 * the new member hold, on an account with two-factor. Returns the organizer's stored code.
		 */
		managedOrganizer(email: string, organizer: string): string | null {
			const account = accountByEmail(email);
			const membership = membershipOf(account, organizer);
			if (!account || !hasMfa(account) || !membership?.verified) return null;
			return onHold(account, membership.organizer) ? null : membership.organizer;
		},

		eventOut(event: MockEvent): EventOut {
			return {
				code: event.code,
				name: event.name,
				kind: event.kind,
				organizer: event.organizer,
				club: event.club,
				start_date: event.startDate,
				end_date: event.endDate
			};
		},

		/** `create_organizer_event`: 403 first, then an unknown club, then the model's checks. */
		createEvent(email: string, body: EventCreateIn): EventResult {
			const organizer = this.managedOrganizer(email, body.organizer);
			if (!organizer) return { ok: false, kind: 'forbidden' };
			let club: string | null = null;
			if (body.club != null) {
				const found = CLUBS.find((c) => looseCode(c.code) === looseCode(body.club as string));
				if (!found) {
					const message = 'Choose an existing club.';
					return {
						ok: false,
						kind: 'validation',
						issues: [{ field: 'body.club', code: 'invalid', message }]
					};
				}
				club = found.code;
			}
			const event: MockEvent = {
				code: `E-MOCK-${String(state.eventCounter + 1).padStart(4, '0')}`,
				name: body.name.trim(),
				kind: body.kind,
				organizer,
				club,
				startDate: body.start_date,
				endDate: body.end_date,
				hasMatches: false,
				hasUploads: false,
				seq: Math.max(0, ...state.events.map((e) => e.seq)) + 1
			};
			const issues = eventCleanIssues(event);
			if (issues.length > 0) return { ok: false, kind: 'validation', issues };
			state.eventCounter += 1;
			state.events.push(event);
			return { ok: true, event };
		},

		/** The Event, when the account may manage it. Anyone else gets the same 404. */
		managedEvent(email: string, code: string): MockEvent | undefined {
			const event = state.events.find((e) => looseCode(e.code) === looseCode(code));
			return event && this.managedOrganizer(email, event.organizer) ? event : undefined;
		},

		/**
		 * `update_organizer_event`: only the fields sent change. A new name or date on an Event a
		 * match names is a 409; the stored value sent again is not a change.
		 */
		updateEvent(email: string, code: string, body: EventUpdateIn): EventResult {
			const event = this.managedEvent(email, code);
			if (!event) return { ok: false, kind: 'not_found' };
			const next: MockEvent = {
				...event,
				...(body.name !== undefined ? { name: body.name.trim() } : {}),
				...(body.kind !== undefined ? { kind: body.kind } : {}),
				...(body.start_date !== undefined ? { startDate: body.start_date } : {}),
				...(body.end_date !== undefined ? { endDate: body.end_date } : {})
			};
			const issues = eventCleanIssues(next);
			if (issues.length > 0) return { ok: false, kind: 'validation', issues };
			const changed =
				next.name !== event.name ||
				next.startDate !== event.startDate ||
				next.endDate !== event.endDate;
			if (changed && event.hasMatches) return { ok: false, kind: 'conflict' };
			Object.assign(event, next);
			return { ok: true, event };
		},

		/** `delete_organizer_event`: 409 when a match or a results file names it. */
		deleteEvent(email: string, code: string): EventResult {
			const event = this.managedEvent(email, code);
			if (!event) return { ok: false, kind: 'not_found' };
			if (event.hasMatches || event.hasUploads) return { ok: false, kind: 'conflict' };
			state.events = state.events.filter((e) => e !== event);
			return { ok: true, event };
		},

		/**
		 * `list_organizer_club_grants`, after the two-factor check: an admin member only, by club
		 * code. Null for an unknown organizer or anyone else (404).
		 */
		clubGrants(email: string, organizer: string): OrganizerClubGrantOut[] | null {
			const membership = accountByEmail(email)?.organizers?.find(
				(m) => looseCode(m.organizer) === looseCode(organizer)
			);
			if (membership?.role !== 'admin') return null;
			// An organizer made in this session (`createOrganizer`) has no grants yet, as on the backend.
			const found = ORGANIZERS.find((o) => o.code === membership.organizer);
			return (found?.clubGrants ?? [])
				.map((grant) => {
					const club = CLUBS.find((c) => c.code === grant.club);
					return {
						club: grant.club,
						name: club?.name ?? '',
						city: club?.city ?? '',
						region: club?.region ?? '',
						created_at: grant.createdAt
					};
				})
				.sort((a, b) => a.club.localeCompare(b.club));
		},

		// CSV results files (`create_results_file`, `get_results_file` in `apps/matches/api.py`)

		/**
		 * `require_step_up`: an account with two-factor needs a two-factor step (a login code or a
		 * code reauthentication) in the last 300 seconds, one without any sign-in step.
		 */
		steppedUp(): boolean {
			const account = this.currentAccount();
			const session = state.session;
			if (!account || !session) return false;
			const last = hasMfa(account)
				? session.mfaAt
				: Math.max(session.at, session.reauthAt ?? session.at);
			return last != null && now() - last <= REAUTHENTICATION_SECONDS;
		},

		/**
		 * After the form checks: the step-up, then the Event (404 for anyone who may not manage it),
		 * then the size. The report is worked out now and shown from the second read on.
		 */
		createResultsFile(
			email: string,
			eventCode: string,
			input: { bytes: Uint8Array; gameTarget: number; location: string }
		): ResultsUploadResult {
			if (!this.steppedUp()) return { ok: false, kind: 'reauthenticate' };
			const event = this.managedEvent(email, eventCode);
			if (!event) return { ok: false, kind: 'not_found' };
			if (input.bytes.length > RESULTS_FILE_MAX_BYTES) return { ok: false, kind: 'too_large' };
			const files = (state.resultsFiles ??= []);
			const next = () => (state.resultsCounter = (state.resultsCounter ?? 0) + 1);
			const outcome = processResultsCsv(input.bytes, {
				playerName: (code) => {
					const player = playerByCode(code);
					const account = player?.accountEmail ? accountByEmail(player.accountEmail) : undefined;
					return player && account?.active !== false ? player.displayName : undefined;
				},
				// As the backend's duplicate check, it skips a match that was voided or corrected since.
				recordedMatch: (key) =>
					files
						.flatMap((f) => f.recorded)
						.find((r) => r.key === key && this.matchByCode(r.match)?.status !== 'voided')?.match,
				nextMatchCode: () => buildCode('match', counterCode(next(), 11, 'RF'))
			});
			const at = new Date().toISOString();
			const file: MockResultsFile = {
				code: `F-MOCK-${String(next()).padStart(4, '0')}`,
				event: event.code,
				uploader: email,
				gameTarget: input.gameTarget,
				location: input.location,
				createdAt: at,
				processedAt: at,
				reads: 0,
				status: outcome.ok ? 'done' : 'failed',
				error: outcome.ok ? null : outcome.error,
				rows: outcome.ok ? outcome.rows : [],
				recorded: outcome.ok ? outcome.recorded : []
			};
			files.push(file);
			event.hasUploads = true;
			// A recorded match names the Event, which locks its name and dates.
			if (file.recorded.length > 0) event.hasMatches = true;
			this.recordFileMatches(file, event);
			return { ok: true, file };
		},

		/**
		 * The matches a file recorded, under its Event: pending trial matches during the organizer's
		 * trial, else confirmed. The report doesn't check scores, so a row that breaks a score rule
		 * has no match here.
		 */
		recordFileMatches(file: MockResultsFile, event: MockEvent): void {
			const trial = accountByEmail(file.uploader)?.organizers?.some(
				(m) => m.organizer === event.organizer && m.in_trial
			);
			for (const { match: code, body } of file.recorded) {
				if (!body) continue;
				// The report already judged the row's age, by the day of the upload.
				const checked = checkMatch(
					{ ...body, game_target: file.gameTarget as GameTarget },
					undefined
				);
				if (!checked.ok || repeatedMatch(checked.fields)) continue;
				state.matches.push({
					...checked.fields,
					...eventPlace(event),
					code,
					status: trial ? 'pending' : 'confirmed',
					submittedBy: file.uploader,
					seq: nextSeq(),
					createdAt: file.createdAt,
					decisions: [],
					resultsFile: file.code,
					...(trial ? { trial } : {})
				});
			}
		},

		/**
		 * The file as the API sends it: `accepted` is the 202, pending with no row processed yet;
		 * `pending` is the first read, part way through; `done` is every row.
		 */
		resultsFileOut(file: MockResultsFile, stage: 'accepted' | 'pending' | 'done'): ResultsFileOut {
			const pending = stage !== 'done';
			const rows =
				stage === 'accepted'
					? []
					: stage === 'pending'
						? file.rows.slice(0, Math.floor(file.rows.length / 2))
						: file.rows;
			const count = (result: ResultsRowOut['result']) =>
				rows.filter((row) => row.result === result).length;
			return {
				code: file.code,
				event: file.event,
				status: pending ? 'pending' : file.status,
				error: pending ? null : file.error,
				recorded: count('recorded'),
				duplicates: count('duplicate'),
				failed: count('failed'),
				game_target: file.gameTarget,
				win_by: 2,
				score_cap: null,
				location: file.location,
				created_at: file.createdAt,
				processed_at: pending ? null : file.processedAt,
				rows: structuredClone(rows)
			};
		},

		/** The uploader's read of a file: pending the first time. Null for anyone else (404). */
		readResultsFile(email: string, code: string): ResultsFileOut | null {
			const file = state.resultsFiles?.find((f) => looseCode(f.code) === looseCode(code));
			if (!file || file.uploader !== email) return null;
			file.reads += 1;
			return this.resultsFileOut(file, file.reads === 1 ? 'pending' : 'done');
		},

		// Helpers for manual testing and e2e (`window.__openMock`)

		/** Makes this session's last sign-in and two-factor steps older than the step-up window. */
		ageSteps(): void {
			const session = state.session;
			if (!session) return;
			const old = now() - REAUTHENTICATION_SECONDS - 1;
			session.at = old;
			if (session.mfaAt != null) session.mfaAt = old;
			session.reauthAt = null;
		},

		/** Turns two-factor on for an account, as if it had enrolled earlier. */
		turnOnTwoFactor(email: string): void {
			const account = accountByEmail(email);
			if (!account || account.totp) return;
			account.totp = { secret: MOCK_TOTP_SECRET, createdAt: now() };
			account.recoveryCodes = this.newRecoveryCodes();
		},

		/**
		 * Publishes a new version of an agreement, as a backend release that raises
		 * `TERMS_OF_SERVICE_VERSION` or `PRIVACY_POLICY_VERSION` would. Every account that
		 * accepted the earlier version is then held until it accepts this one.
		 */
		moveAgreementVersion(agreement: AgreementName): void {
			const current = state.agreementVersions ?? AGREEMENT_VERSIONS;
			// An account with no versions of its own accepted the ones current until now.
			for (const account of state.accounts) account.accepted ??= { ...current };
			state.agreementVersions = { ...current, [agreement]: current[agreement] + 1 };
		},

		/** Takes an account out of an organizer, as an admin removing it would. */
		removeMembership(email: string, organizer: string): void {
			const account = accountByEmail(email);
			if (!account?.organizers) return;
			const left = membershipOf(account, organizer)?.organizer;
			if (left !== undefined) delete account.organizerHolds?.[left];
			account.organizers = account.organizers.filter((m) => m.organizer !== left);
		}
	};
}

/**
 * The order `viewer_state` picks one state in when a match is in several (backend#423,
 * `VIEWER_STATE_PRIORITY` in apps/matches/workflow.py): the first that holds wins.
 */
const VIEWER_STATE_PRIORITY: readonly MyMatchState[] = [
	'voided',
	'disputed',
	'needs-you',
	'on-hold',
	'waiting',
	'confirmed'
];

/**
 * The one state of a match the player `ownCode` played in, from their side (`viewer_state`): the
 * first of `VIEWER_STATE_PRIORITY` that holds. Every match is in at least Confirmed, Disputed,
 * Voided or a pending state, so one always holds.
 */
function viewerStateOf(m: MockMatch, ownCode: string): MyMatchState {
	return VIEWER_STATE_PRIORITY.find((st) => inMyState(m, ownCode, st))!;
}

/**
 * Whether a match the player `ownCode` played in is in `state`, from their side (backend#407,
 * `_state_filter`): the rules of `list_my_matches`' `show` filter and of `viewer_state`.
 *
 * - `needs-you`: pending and no one on the player's team confirmed, or held, not voided, with no
 *   Event and no Club, and no one on the player's team vouched.
 * - `waiting`: pending and the player's team confirmed.
 * - `disputed`, `confirmed`, `voided`: the status.
 * - `on-hold`: held and not voided, whoever may vouch.
 */
function inMyState(m: MockMatch, ownCode: string, state: MyMatchState): boolean {
	const side = m.teamA.includes(ownCode) ? 'A' : 'B';
	const team = side === 'A' ? m.teamA : m.teamB;
	const confirmed = m.decisions.some((d) => d.decision === 'confirm' && team.includes(d.player));
	switch (state) {
		case 'needs-you':
			return (
				(m.status === 'pending' && !confirmed) ||
				(!!m.hold && m.status !== 'voided' && !m.event && !m.club && !m.hold.vouched.includes(side))
			);
		case 'waiting':
			return m.status === 'pending' && confirmed;
		case 'on-hold':
			return !!m.hold && m.status !== 'voided';
		case 'disputed':
		case 'confirmed':
		case 'voided':
			return m.status === state;
	}
}

/**
 * `workflow.can_dispute` for a player in the match: it is not voided, and they never disputed it. A
 * dispute they withdrew or an organizer settled is still their one dispute.
 */
function canDispute(m: MockMatch, ownCode: string): boolean {
	return (
		m.status !== 'voided' &&
		!m.decisions.some((d) => d.player === ownCode && d.decision === 'dispute')
	);
}

/**
 * The players with an open dispute, as `workflow.open_disputes_of`: they disputed the match in its
 * current disputed period and did not withdraw. Empty when the match is not disputed.
 */
function openDisputes(m: MockMatch): Set<string> {
	if (m.status !== 'disputed') return new Set();
	const withdrew = new Set(
		m.decisions.filter((d) => d.decision === 'withdraw').map((d) => d.player)
	);
	return new Set(
		m.decisions
			.slice(m.disputedSince ?? 0)
			.filter((d) => d.decision === 'dispute' && !withdrew.has(d.player))
			.map((d) => d.player)
	);
}

/** The UTC day, `YYYY-MM-DD`, some days after a moment. */
function utcDayAfter(moment: string | Date, days: number): string {
	const day = new Date(moment);
	day.setUTCDate(day.getUTCDate() + days);
	return day.toISOString().slice(0, 10);
}

/** The match is no longer disputed, so nothing of the disputed period is kept. */
function endDisputedPeriod(m: MockMatch): void {
	delete m.disputedFrom;
	delete m.disputedSince;
}

/** The history order: newest played date first, then the latest submitted. */
function newestFirst(a: MockMatch, b: MockMatch): number {
	return a.playedOn === b.playedOn ? b.seq - a.seq : a.playedOn < b.playedOn ? 1 : -1;
}

/** The same fingerprint idea as `match_fingerprint`: player and team order do not matter. */
function fingerprint(
	teamA: readonly string[],
	teamB: readonly string[],
	playedOn: string,
	games: readonly { a: number; b: number }[]
): string {
	const first = [...teamA].sort().join(',');
	const second = [...teamB].sort().join(',');
	const swapped = first > second;
	const scores = games.map((g) => (swapped ? `${g.b}-${g.a}` : `${g.a}-${g.b}`)).join(' ');
	return [swapped ? second : first, swapped ? first : second, playedOn, scores].join('|');
}

/** `_in_body`: the issues for a request field are located in the body. */
const BODY_FIELDS = new Set([
	'format',
	'played_on',
	'team_a',
	'team_b',
	'games',
	'best_of',
	'scoring_type',
	'game_target',
	'win_by',
	'score_cap'
]);

function inBody(issue: Issue): FieldIssue {
	const root = issue.field.split('.')[0];
	return BODY_FIELDS.has(root) ? { ...issue, field: `body.${issue.field}` } : issue;
}

/** The store the default handlers use. Tests call `resetMockStore()` between cases. */
export const mockStore = createMockStore();

export function resetMockStore(): void {
	mockStore.reset();
}
