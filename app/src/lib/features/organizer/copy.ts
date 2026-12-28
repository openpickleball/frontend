/**
 * Every string the organizer Event screens show, so the components and the tests share them.
 * Plain words: "Event", "organizer" and "player".
 */
import { AGREEMENTS_REQUIRED, isAppError, type AppError } from '#lib/api/index.js';
import { MATCH_MAX_AGE_DAYS } from '#lib/domain/index.js';
import { session } from '#lib/features/auth/index.js';

/** The `/organizer` page's title, also in the nav: a member's Events, and a club admin's clubs. */
export const PAGE_TITLE = 'Organize';
/** Its first section, for organizer members. */
export const EVENTS_TITLE = 'Events';
export const ORGANIZERS_ERROR = "We couldn't load your organizers.";
export const NEW_EVENT = 'New Event';
/** In the place of New Event, when no organizer of the player is verified or waits for it. */
export const NO_EVENTS_YET_WHY =
	"You can't create Events yet. OPEN has to verify one of your organizers first. They are listed under Your organizers on this page.";
export const EDIT_EVENT = 'Edit Event';
export const EVENT_CREATED = 'Event created';

export const waitingForVerification = (name: string) =>
	`${name} is waiting for verification. You can create Events once OPEN verifies it.`;

/** The trial every new organizer starts with (backend#376). Numbers and the date come from the backend. */
export const trialTitle = (name: string, confirmed: number, required: number) =>
	`${name} is in its trial: ${confirmed} of ${required} matches confirmed.`;
/** What the trial's "What this means" is about, for a screen reader. */
export const trialAbout = (name: string) => `for ${name}'s trial`;
export const TRIAL_TEXT =
	'Every new organizer starts with a trial. During it, a match from your Events counts once a player on each team confirms it, or an OPEN moderator releases it.';
export const trialProgressLabel = (name: string) => `${name}: matches confirmed in the trial`;
export const trialEnd = (date: string, required: number) =>
	`The trial can end on ${date} at the earliest. The date alone doesn't end it. It also needs all ${required} matches confirmed, and no open dispute or possible duplicate hold on your matches.`;

export const LIST_EMPTY_TITLE = 'No Events yet';
export const LIST_EMPTY_TEXT = 'Events your organizers create show here.';
export const PAST_THE_END_TITLE = 'There are no Events on this page';
export const BACK_TO_NEWEST = 'Back to the newest';
export const LIST_ERROR = "We couldn't load your Events.";
export const LIST_LABEL = 'Your Events';

export const KIND_NOTE = 'A new kind applies only to matches recorded after the change.';
export const FIXED_NOTE = "The organizer and club can't change.";
export const CLUB_CODE_HINT = 'Optional. The club gives you its code.';
export const CLUB_PICKER_HINT = 'Optional. Only clubs that allow this organizer are listed.';
export const NO_CLUB = 'No club';
export const CHOOSE_KIND = 'Choose a kind';
export const CHOOSE_ORGANIZER = 'Choose an organizer';

export const CREATE_FORBIDDEN =
	"You can't create Events for this organizer right now. The organizer must be verified, and you need two-factor sign-in turned on. If you joined lately, you may have to wait.";
export const NOT_SAVED = 'The Event could not be saved. Try again.';
export const EDIT_LOCKED =
	"This Event has matches, so its name and dates can't change. You can still change the kind.";
export const EVENT_GONE =
	"This Event can't be changed. It may have been deleted, or you may no longer manage it. If you joined lately, you may have to wait.";
export const DELETE_PROTECTED = "This Event has matches or results files, so it can't be deleted.";
export const TWO_FACTOR_LINK = 'Set up two-factor';

export const deleteTitle = (name: string) => `Delete ${name}?`;
export const DELETE_TEXT = 'This removes the Event. It cannot be undone.';

/** The fields the Event form has, in the order it shows them. */
export const EVENT_FIELDS = [
	'name',
	'kind',
	'organizer',
	'club',
	'start_date',
	'end_date'
] as const;
export type EventField = (typeof EVENT_FIELDS)[number];

export type EventAction = 'create' | 'edit' | 'delete';

/** What to show for a refused Event action: a form message, and field messages for a 422. */
export type EventErrorCopy = {
	message: string | null;
	/** True when the message should link to two-factor setup. */
	twoFactorLink: boolean;
	fields: Partial<Record<EventField, string>>;
};

const isField = (name: string): name is EventField =>
	(EVENT_FIELDS as readonly string[]).includes(name);

/**
 * The copy for one refused Event action, by status (criteria 5 to 8 of the plan). A 422 puts each
 * message on its field, and any message for another field, or none, becomes the form message.
 */
export function eventErrorCopy(error: unknown, action: EventAction): EventErrorCopy {
	const copy = (message: string | null, twoFactorLink = false): EventErrorCopy => ({
		message,
		twoFactorLink,
		fields: {}
	});
	if (!isAppError(error)) return copy(NOT_SAVED);
	const appError: AppError = error;
	// Held until the player accepts the updated terms (backend ADR 0082): not about the organizer.
	if (appError.code === AGREEMENTS_REQUIRED) return copy(appError.message);
	switch (appError.status) {
		case 403:
			if (action === 'create') return copy(CREATE_FORBIDDEN, session.mfaEnrolled !== true);
			break;
		case 404:
			if (action !== 'create') return copy(EVENT_GONE);
			break;
		case 409:
			if (action === 'create') return copy(NOT_SAVED);
			return copy(action === 'edit' ? EDIT_LOCKED : DELETE_PROTECTED);
		case 422: {
			const fields: Partial<Record<EventField, string>> = {};
			const others: string[] = [];
			for (const [name, messages] of Object.entries(appError.fields)) {
				if (!messages[0]) continue;
				if (isField(name)) fields[name] = messages[0];
				else others.push(messages[0]);
			}
			const none = Object.keys(fields).length === 0;
			return {
				message: others[0] ?? (none ? appError.message : null),
				twoFactorLink: false,
				fields
			};
		}
	}
	return copy(appError.message);
}

// CSV results files: the Event page with the upload form, and the report.

/** The Event page's title while the Event is read, or when it isn't found. */
export const EVENT_TITLE = 'Event';
export const UPLOAD_RESULTS = 'Upload results';
/** The id of the Event page's Upload results section, for links to the form. */
export const UPLOAD_ANCHOR = 'upload-results';
export const uploadResultsFor = (name: string) => `Upload results for ${name}`;
export const BACK_TO_ORGANIZE = 'Back to Organize';
export const EVENT_NOT_FOUND =
	"We couldn't find this Event. It may have been deleted, or you may no longer manage it. If you joined lately, you may have to wait.";
export const EVENT_LOAD_ERROR = "We couldn't load this Event.";
export const LOADING_EVENT = 'Loading the Event…';
export const TRY_AGAIN = 'Try again';

/** The rules every file has to keep, always shown under the file field. */
export const UPLOAD_KEY_RULES = [
	'Every player needs an OPEN Code.',
	`Upload each match within ${MATCH_MAX_AGE_DAYS} days of the day it was played.`,
	'Only rows without problems are recorded.'
] as const;
/** What a file that repeats matches does, under its own title. */
export const DUPLICATES_TITLE = 'Duplicates and uploading a file again';
export const DUPLICATE_NOTES = [
	'A row is a duplicate when OPEN already has its match, from an upload or a confirmed player report. A new matchNumber still makes it a duplicate, unless the file also lists the match OPEN has.',
	`So you can upload a fixed file again: the rows already recorded show as duplicates, or as too old after ${MATCH_MAX_AGE_DAYS} days.`,
	"A row whose match you corrected or voided here is recorded again. If you don't want that, take the row out first."
] as const;
/** Two matches of the same teams on one day (frontend#783, backend ADR 0148), under its own title. */
export const SAME_DAY_TITLE = 'Two matches of the same teams on one day';
export const SAME_DAY_NOTES = [
	'List every match the two teams played that day, each in its own row.',
	"When two of them have the same scores, OPEN can't tell them from one match listed twice. Give each its own matchNumber. Matches with different scores don't need one.",
	"matchNumber is an optional last column, after teamBGame5. It's a whole number from 1 to 999999 that you choose, different for each match of the same two teams that day.",
	'Uploading the same file again adds nothing, unless you corrected or voided one of its matches since.',
	"If a score is wrong, correct the match on OPEN. Don't give it a new number, or it's recorded as another match."
] as const;
/** What the report's messages about `matchNumber` ask for. */
export const SAME_DAY_REPORT_INTRO = 'What the review and the report may tell you:';
export const SAME_DAY_REPORT_NOTES = [
	"The number isn't a whole number from 1 to 999999: fix that cell, or leave it empty.",
	'The number belongs to another match: you already used it for these teams that day, with other scores. Correct that match on OPEN, or give this one a new number.',
	'The match was already submitted, and the message mentions matchNumber: if it is another match, upload a file that lists every match of these teams with these scores, each with its own number.'
] as const;
export const CSV_FORMAT_URL = 'https://partner.openpb.org/match-results-csv/';
export const CSV_TEMPLATE_URL = 'https://partner.openpb.org/match-results-template.csv';
export const CSV_FORMAT_LINK = 'The CSV format';
export const CSV_TEMPLATE_LINK = 'A template to start from';

export const FILE_LABEL = 'CSV file';
export const FILE_HINT = 'At most 1 MiB and 1000 match rows.';
export const GAME_TARGET_LABEL = 'Game target';
export const GAME_TARGET_HINT =
	'The points a game is played to. It applies to every match in the file.';
/** What "Win by and score cap" says first here. The rest of that row is Record a match's. */
export const WIN_BY_AND_CAP_NOTE =
	'Both apply to every match in the file. Matches played under other rules need a file of their own.';
export const LOCATION_LABEL = 'Location (optional)';
export const LOCATION_HINT = 'A court or park. It applies to every match in the file.';

export const CHOOSE_FILE = 'Choose a CSV file.';
export const FILE_UNREADABLE = "We couldn't read this file. Choose it again.";
export const UPLOAD_ACCEPTED_UNREADABLE =
	"We received your file, but we couldn't open its report here. There's no need to send it again.";
export const FILE_TOO_LARGE = 'This file is larger than 1 MiB. Split it into smaller files.';
export const TOO_MANY_ROWS =
	'This file has more than 1000 match rows. Split it into smaller files.';
export const UPLOAD_GONE =
	"You can't upload results for this Event. It may have been deleted, or you may no longer manage it. If you joined lately, you may have to wait.";
export const UPLOAD_NEEDS_TWO_FACTOR = 'Uploading results needs two-factor sign-in.';
export const REPORT_NEEDS_TWO_FACTOR = 'Reading this report needs two-factor sign-in.';
export const NETWORK_PROBLEM = 'Check your connection, then try again.';

export const REPORT_TITLE = 'Results file';
export const CHECKING = 'Checking your file…';
export const rowsChecked = (count: number) =>
	count === 1 ? '1 row checked so far.' : `${count} rows checked so far.`;
export const STILL_CHECKING = 'This file is still being checked. Check again in a minute.';
export const CHECK_AGAIN = 'Check again';
export const ONLY_GOOD_ROWS = 'Only rows without problems were recorded.';
export const REPORT_NOT_FOUND =
	"We couldn't find this results file. Only the organizer member who uploaded it can see its report.";
export const REPORT_ERROR = "We couldn't load this results file.";
export const LOADING_REPORT = 'Loading the results file…';
export const ROWS_LABEL = 'Rows';
export const ROWS_TABLE_LABEL = 'Rows table';
export const SUMMARY_TITLE = 'Summary';
export const DUPLICATES_LABEL = 'Duplicates';
export const LOCATION_SHOWN = 'Location';
const points = (count: number) => (count === 1 ? '1 point' : `${count} points`);
/** The rules a file's games were played by, as the review and the report always show them. */
export const gameRules = (rules: {
	gameTarget: number;
	winBy: number;
	scoreCap: number | null;
}): { label: string; value: string }[] => [
	{ label: GAME_TARGET_LABEL, value: points(rules.gameTarget) },
	{ label: 'Win by', value: points(rules.winBy) },
	{ label: 'Score cap', value: rules.scoreCap === null ? 'None' : points(rules.scoreCap) }
];
/** The report's column heads, in order. */
export const REPORT_COLUMNS = {
	row: 'Row',
	result: 'Result',
	match: 'Match',
	details: 'Details'
} as const;
export const FAILED_ROWS_ONLY = 'Failed rows only';
export const UPLOAD_FIXED = 'Upload a fixed file';
export const NO_MATCH = 'None';
export const WHOLE_ROW = 'Whole row';
export const WARNING = 'Warning';

/** Each row result in plain words. */
export const RESULT_LABELS = {
	recorded: 'Recorded',
	duplicate: 'Duplicate',
	failed: 'Failed'
} as const;

/** What a file that failed as a whole says, by its `error` code. */
export const FILE_ERRORS: Record<string, string> = {
	not_utf8: 'Save the file as UTF-8 and upload it again.',
	malformed: "The file isn't valid CSV. Check for a quote that is never closed.",
	bad_header: "The header row doesn't match the CSV format.",
	no_rows: 'The file has a header but no match rows.',
	too_many_rows:
		'The file has more than 1000 match rows. No row was recorded. Split it into smaller files.',
	expired: "The file couldn't be checked in time. Upload it again.",
	voided:
		"This upload's matches were voided while the file was still being checked, so the rest of it wasn't recorded."
};
export const FILE_ERROR_OTHER = "The file couldn't be checked.";
export const fileErrorCopy = (code: string | null): string =>
	(code && Object.hasOwn(FILE_ERRORS, code) ? FILE_ERRORS[code] : null) ?? FILE_ERROR_OTHER;

/** The fields of the upload form, in the order it shows them, keyed as the backend's 422. */
export const UPLOAD_FIELDS = ['file', 'game_target', 'win_by', 'score_cap', 'location'] as const;
export type UploadField = (typeof UPLOAD_FIELDS)[number];

// Creating an organizer (#424): `/organizer/new`, from "Become an organizer" in Settings.

export const BECOME_ORGANIZER = 'Become an organizer';
export const BECOME_ORGANIZER_HINT = 'Run events and send their results to OPEN';
/** What the create page says before the form. It promises nothing about verification. */
export const CREATE_ORGANIZER_NOTES = [
	'An organizer runs events, such as a league, a ladder or a tournament, and sends their results to OPEN.',
	'You create it here and become its admin. Its matches count only after an OPEN moderator verifies it.'
] as const;
export const ORGANIZER_NAME_LABEL = 'Organizer name';
export const ORGANIZER_NAME_HINT = 'The name of your league, club or group.';
/** The longest name the backend takes (`OrganizerCreateIn`). */
export const ORGANIZER_NAME_MAX = 200;
export const CREATE_ORGANIZER = 'Create organizer';
export const ORGANIZER_CREATED = 'Organizer created';
export const ENTER_ORGANIZER_NAME = 'Enter a name for the organizer.';
export const CREATE_EMAIL_UNVERIFIED = 'Verify your email address before you create an organizer.';
export const CREATE_LIMIT =
	"You're already an admin of as many organizers as one account can create.";
export const CREATE_FAILED = 'The organizer could not be created. Try again.';
export const tooManyRequests = (wait: string) => `Too many requests. Try again ${wait}.`;
