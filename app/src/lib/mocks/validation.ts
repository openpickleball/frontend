/**
 * Request validation the way ninja and pydantic do it, before any service runs.
 *
 * A pydantic error names the location (`body.games.0.team_a`), its type and pydantic's
 * message, and ninja returns all of them together as a 422 (`config/api_errors.py`).
 * The score and player rules come after this, from the domain validators
 * (`store.submitMatch`), as in the backend where `validate_match` runs inside the view.
 */
import {
	BEST_OF_VALUES,
	EVENT_KINDS,
	GAME_TARGETS,
	MATCH_FORMATS,
	MATCH_STATUSES,
	SCORING_TYPES,
	WIN_BY_VALUES,
	type MatchFormat,
	type MatchStatus
} from '../domain/models';
import { MAX_SEPARATE_FROM } from '../domain/repeat-match';
import { RESULTS_LOCATION_MAX } from '../domain/results-file';
import { emailError, normalizeEmail } from '../domain/schemas';
import { DEFAULT_WIN_BY } from '../domain/scores';
import { MEMBER_ROLES } from './fixtures';
import type { FieldIssue } from './store';

/** The longest team and game lists the schema takes (`MAX_TEAM_ENTRIES`, `MAX_GAME_ENTRIES`). */
export const MAX_TEAM_ENTRIES = 10;
export const MAX_GAME_ENTRIES = 20;
/** The longest text `separate_from` takes as a code. Longer than any code, so typed ones fit. */
export const SEPARATE_FROM_CODE_MAX_LENGTH = 64;

const isObject = (value: unknown): value is Record<string, unknown> =>
	typeof value === 'object' && value !== null && !Array.isArray(value);

function choices(values: readonly (string | number)[]): string {
	const words = values.map((v) => (typeof v === 'string' ? `'${v}'` : String(v)));
	if (words.length <= 2) return words.join(' or ');
	return `${words.slice(0, -1).join(', ')} or ${words[words.length - 1]}`;
}

const missing = (field: string): FieldIssue => ({
	field,
	code: 'missing',
	message: 'Field required'
});

function enumIssue(field: string, values: readonly (string | number)[]): FieldIssue {
	return { field, code: 'invalid_choice', message: `Input should be ${choices(values)}` };
}

const isDate = (value: unknown): boolean => {
	if (typeof value !== 'string') return false;
	const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value);
	return match !== null;
};

/** Issues in the shape of `MatchCreateIn`, or an empty list when the body is well-formed. */
export function matchCreateIssues(body: unknown): FieldIssue[] {
	if (!isObject(body)) {
		return [
			{
				field: 'body',
				code: 'model_attributes_type',
				message: 'Input should be a valid dictionary or object to extract fields from'
			}
		];
	}
	const issues: FieldIssue[] = [];

	if (body.format === undefined) issues.push(missing('body.format'));
	else if (!MATCH_FORMATS.includes(body.format as never)) {
		issues.push(enumIssue('body.format', MATCH_FORMATS));
	}

	if (body.played_on === undefined) issues.push(missing('body.played_on'));
	else if (!isDate(body.played_on)) {
		issues.push({
			field: 'body.played_on',
			code: 'date_from_datetime_parsing',
			message: 'Input should be a valid date or datetime'
		});
	}

	for (const key of ['team_a', 'team_b'] as const) {
		const field = `body.${key}`;
		const value = body[key];
		if (value === undefined) issues.push(missing(field));
		else if (!Array.isArray(value)) {
			issues.push({ field, code: 'list_type', message: 'Input should be a valid list' });
		} else if (value.length > MAX_TEAM_ENTRIES) {
			issues.push({
				field,
				code: 'too_long',
				message: `Enter at most ${MAX_TEAM_ENTRIES} players for a team.`
			});
		} else {
			value.forEach((entry, index) => {
				if (typeof entry !== 'string') {
					issues.push({
						field: `${field}.${index}`,
						code: 'string_type',
						message: 'Input should be a valid string'
					});
				}
			});
		}
	}

	const games = body.games;
	if (games === undefined) issues.push(missing('body.games'));
	else if (!Array.isArray(games)) {
		issues.push({
			field: 'body.games',
			code: 'list_type',
			message: 'Input should be a valid list'
		});
	} else if (games.length > MAX_GAME_ENTRIES) {
		issues.push({
			field: 'body.games',
			code: 'too_long',
			message: `Enter at most ${MAX_GAME_ENTRIES} games.`
		});
	} else {
		games.forEach((game, index) => {
			const base = `body.games.${index}`;
			if (!isObject(game)) {
				issues.push({
					field: base,
					code: 'model_attributes_type',
					message: 'Input should be a valid dictionary or object to extract fields from'
				});
				return;
			}
			for (const side of ['team_a', 'team_b'] as const) {
				const score = game[side];
				if (score === undefined) issues.push(missing(`${base}.${side}`));
				else if (typeof score !== 'number' || !Number.isInteger(score)) {
					issues.push({
						field: `${base}.${side}`,
						code: 'int_type',
						message: 'Input should be a valid integer'
					});
				}
			}
		});
	}

	if (body.best_of != null && !BEST_OF_VALUES.includes(body.best_of as never)) {
		issues.push(enumIssue('body.best_of', BEST_OF_VALUES));
	}
	if (body.scoring_type != null && !SCORING_TYPES.includes(body.scoring_type as never)) {
		issues.push(enumIssue('body.scoring_type', SCORING_TYPES));
	}
	if (body.game_target != null && !GAME_TARGETS.includes(body.game_target as never)) {
		issues.push(enumIssue('body.game_target', GAME_TARGETS));
	}
	if (body.win_by != null && !WIN_BY_VALUES.includes(body.win_by as never)) {
		issues.push(enumIssue('body.win_by', WIN_BY_VALUES));
	}
	if (body.score_cap != null && !Number.isInteger(body.score_cap)) {
		issues.push({
			field: 'body.score_cap',
			code: 'int_type',
			message: 'Input should be a valid integer'
		});
	}
	return issues;
}

/** Issues in the shape of `MatchSubmitIn`: `MatchCreateIn`'s, and `separate_from`'s. */
export function matchSubmitIssues(body: unknown): FieldIssue[] {
	const issues = matchCreateIssues(body);
	if (!isObject(body) || body.separate_from === undefined) return issues;
	const field = 'body.separate_from';
	const codes = body.separate_from;
	if (!Array.isArray(codes)) {
		issues.push({ field, code: 'list_type', message: 'Input should be a valid list' });
	} else if (codes.length > MAX_SEPARATE_FROM) {
		const message = `Enter at most ${MAX_SEPARATE_FROM} matches.`;
		issues.push({ field, code: 'too_long', message });
	} else {
		codes.forEach((entry, index) => {
			if (typeof entry !== 'string') {
				const message = 'Input should be a valid string';
				issues.push({ field: `${field}.${index}`, code: 'string_type', message });
			} else if (entry.length > SEPARATE_FROM_CODE_MAX_LENGTH) {
				const message = `String should have at most ${SEPARATE_FROM_CODE_MAX_LENGTH} characters`;
				issues.push({ field: `${field}.${index}`, code: 'string_too_long', message });
			}
		});
	}
	return issues;
}

/** The limits of `MatchHistoryPagination.Input`. */
export const HISTORY_PAGE_SIZE = 20;
export const HISTORY_MAX_PAGE_SIZE = 100;

export type PageQuery = { limit: number; offset: number };

/** Ninja's `limit` (1 to 100, default 20) and `offset` (0 or more, default 0). */
export function pageQuery(
	rawLimit: string | null,
	rawOffset: string | null
): { ok: true; value: PageQuery } | { ok: false; issues: FieldIssue[] } {
	const issues: FieldIssue[] = [];
	const read = (
		name: 'limit' | 'offset',
		raw: string | null,
		fallback: number,
		min: number,
		max?: number
	) => {
		if (raw === null) return fallback;
		const field = `query.${name}`;
		if (!/^[+-]?\d+$/.test(raw.trim())) {
			issues.push({
				field,
				code: 'int_parsing',
				message: 'Input should be a valid integer, unable to parse string as an integer'
			});
			return fallback;
		}
		const value = Number(raw);
		if (value < min) {
			issues.push({
				field,
				code: 'greater_than_equal',
				message: `Input should be greater than or equal to ${min}`
			});
		} else if (max !== undefined && value > max) {
			issues.push({
				field,
				code: 'less_than_equal',
				message: `Input should be less than or equal to ${max}`
			});
		}
		return value;
	};
	const limit = read('limit', rawLimit, HISTORY_PAGE_SIZE, 1, HISTORY_MAX_PAGE_SIZE);
	const offset = read('offset', rawOffset, 0, 0);
	return issues.length > 0 ? { ok: false, issues } : { ok: true, value: { limit, offset } };
}

/** `ViewAs`: whom a player read may answer as, in place of the caller. */
export const VIEW_AS = ['signed_in'] as const;

/** `view_as`: absent, or one of `VIEW_AS`. Anything else (an empty value included) is an issue. */
export const viewAsIssues = (raw: string | null): FieldIssue[] =>
	raw === null || (VIEW_AS as readonly string[]).includes(raw)
		? []
		: [enumIssue('query.view_as', VIEW_AS)];

/** `MyMatchState`, the values of `list_my_matches`'s `show` filter, in the schema's order. */
export const MY_MATCH_STATES = [
	'needs-you',
	'waiting',
	'disputed',
	'on-hold',
	'confirmed',
	'voided'
] as const;

export type MyMatchState = (typeof MY_MATCH_STATES)[number];

/**
 * `MyMatchesQuery.show`, every `?show=` value in order. An unknown or empty value is an
 * `invalid_choice` issue at `query.filters.show.<index>`, which names the choices but never the
 * value sent.
 */
export function showQuery(
	raw: readonly string[]
): { ok: true; value: MyMatchState[] } | { ok: false; issues: FieldIssue[] } {
	const issues = raw.flatMap((value, index) =>
		(MY_MATCH_STATES as readonly string[]).includes(value)
			? []
			: [enumIssue(`query.filters.show.${index}`, MY_MATCH_STATES)]
	);
	return issues.length > 0 ? { ok: false, issues } : { ok: true, value: raw as MyMatchState[] };
}

/**
 * `MyMatchesQuery.format`: one of the two match formats, or absent. Anything else (an empty value
 * included) is an `invalid_choice` issue at `query.filters.format`, which never echoes the value
 * sent.
 */
export function formatQuery(
	raw: string | null
): { ok: true; value: MatchFormat | null } | { ok: false; issues: FieldIssue[] } {
	if (raw === null) return { ok: true, value: null };
	return (MATCH_FORMATS as readonly string[]).includes(raw)
		? { ok: true, value: raw as MatchFormat }
		: { ok: false, issues: [enumIssue('query.filters.format', MATCH_FORMATS)] };
}

/** `list_event_matches`'s filters: any of several statuses, and a results file's code. */
export function eventMatchesQuery(
	params: URLSearchParams
):
	| { ok: true; value: { statuses: MatchStatus[]; resultsFile: string | null } }
	| { ok: false; issues: FieldIssue[] } {
	const raw = params.getAll('status');
	const issues = raw.flatMap((value, index) =>
		(MATCH_STATUSES as readonly string[]).includes(value)
			? []
			: [enumIssue(`query.status.${index}`, MATCH_STATUSES)]
	);
	if (issues.length > 0) return { ok: false, issues };
	const value = { statuses: raw as MatchStatus[], resultsFile: params.get('results_file') };
	return { ok: true, value };
}

/** The limits of `EventPagination.Input`, the same as the match history's. */
export const EVENTS_PAGE_SIZE = HISTORY_PAGE_SIZE;
export const EVENTS_MAX_PAGE_SIZE = HISTORY_MAX_PAGE_SIZE;

const EVENT_CREATE_FIELDS = ['organizer', 'name', 'kind', 'start_date', 'end_date', 'club'];
const EVENT_UPDATE_FIELDS = ['name', 'kind', 'start_date', 'end_date'];

/**
 * Issues in the shape of `EventCreateIn` (every field but `club` required, `club` a string or
 * null) or `EventUpdateIn` (every field optional, null refused), and no other field.
 */
function eventIssues(body: unknown, mode: 'create' | 'update'): FieldIssue[] {
	if (!isObject(body)) {
		return [
			{
				field: 'body',
				code: 'model_attributes_type',
				message: 'Input should be a valid dictionary or object to extract fields from'
			}
		];
	}
	const issues: FieldIssue[] = [];
	const allowed = mode === 'create' ? EVENT_CREATE_FIELDS : EVENT_UPDATE_FIELDS;
	for (const key of allowed) {
		const field = `body.${key}`;
		const value = body[key];
		if (value === undefined) {
			if (mode === 'create' && key !== 'club') issues.push(missing(field));
			continue;
		}
		if (key === 'club' && value === null) continue;
		if (key === 'kind') {
			if (!EVENT_KINDS.includes(value as never)) issues.push(enumIssue(field, EVENT_KINDS));
		} else if (key === 'start_date' || key === 'end_date') {
			if (!isDate(value)) {
				issues.push({
					field,
					code: 'date_from_datetime_parsing',
					message: 'Input should be a valid date or datetime'
				});
			}
		} else if (typeof value !== 'string') {
			issues.push({ field, code: 'string_type', message: 'Input should be a valid string' });
		}
	}
	for (const key of Object.keys(body)) {
		if (!allowed.includes(key)) {
			issues.push({
				field: `body.${key}`,
				code: 'extra_forbidden',
				message: 'Extra inputs are not permitted'
			});
		}
	}
	return issues;
}

export const eventCreateIssues = (body: unknown) => eventIssues(body, 'create');
export const eventUpdateIssues = (body: unknown) => eventIssues(body, 'update');

/** `OrganizerReportReason`, as the schema lists it. `schema-drift.test.ts` pins it. */
export const ORGANIZER_REPORT_REASONS = [
	'wrong_results',
	'fake_matches',
	'ignores_disputes',
	'misuses_player_data',
	'other'
] as const;

/** `ClubReportReason`, as the schema lists it. `schema-drift.test.ts` pins it. */
export const CLUB_REPORT_REASONS = [
	'pretends_to_be_another_club',
	'duplicate',
	'offensive_name',
	'not_a_real_club',
	'other'
] as const;

/** `ClubPictureReportReason`, as the schema lists it. `schema-drift.test.ts` pins it. */
export const CLUB_PICTURE_REPORT_REASONS = [
	'sexual_content',
	'violence_or_hate',
	'not_this_club',
	'shows_a_person',
	'other'
] as const;

/** Issues in the shape of `OrganizerReportIn`: one listed reason. Other fields are ignored, as ninja does. */
export function organizerReportIssues(body: unknown): FieldIssue[] {
	if (!isObject(body)) {
		return [
			{
				field: 'body',
				code: 'model_attributes_type',
				message: 'Input should be a valid dictionary or object to extract fields from'
			}
		];
	}
	if (body.reason === undefined) return [missing('body.reason')];
	if (!ORGANIZER_REPORT_REASONS.includes(body.reason as never)) {
		return [enumIssue('body.reason', ORGANIZER_REPORT_REASONS)];
	}
	return [];
}

/** `PictureReportReason`, as the schema lists it. `schema-drift.test.ts` pins it. */
export const PICTURE_REPORT_REASONS = [
	'sexual_content',
	'violence_or_hate',
	'not_this_player',
	'other'
] as const;

/**
 * Issues in the shape of `PictureReportIn`: one listed reason and nothing else, since the schema
 * forbids other fields (there is no free text).
 */
export function pictureReportIssues(body: unknown): FieldIssue[] {
	if (!isObject(body)) {
		return [
			{
				field: 'body',
				code: 'model_attributes_type',
				message: 'Input should be a valid dictionary or object to extract fields from'
			}
		];
	}
	const issues: FieldIssue[] = Object.keys(body)
		.filter((key) => key !== 'reason')
		.map((key) => ({
			field: `body.${key}`,
			code: 'extra_forbidden',
			message: 'Extra inputs are not permitted'
		}));
	if (body.reason === undefined) issues.push(missing('body.reason'));
	else if (!PICTURE_REPORT_REASONS.includes(body.reason as never)) {
		issues.push(enumIssue('body.reason', PICTURE_REPORT_REASONS));
	}
	return issues;
}

/** `DisputeOutcome`, as the schema lists it. `schema-drift.test.ts` pins it. */
export const DISPUTE_OUTCOMES = ['confirmed', 'voided'] as const;

/** `VoidResolution`, as the schema lists it. */
export const VOID_RESOLUTIONS = ['restored', 'upheld'] as const;

/** The longest settle reason the schema takes. */
export const SETTLE_REASON_MAX_LENGTH = 1000;

/** A settle reason: a string of 1 to 1000 characters. Pydantic does not strip it. */
function reasonIssues(reason: unknown): FieldIssue[] {
	const field = 'body.reason';
	if (reason === undefined) return [missing(field)];
	if (typeof reason !== 'string') {
		return [{ field, code: 'string_type', message: 'Input should be a valid string' }];
	}
	if (reason.length < 1) {
		return [
			{ field, code: 'string_too_short', message: 'String should have at least 1 character' }
		];
	}
	if (reason.length > SETTLE_REASON_MAX_LENGTH) {
		return [
			{
				field,
				code: 'string_too_long',
				message: `String should have at most ${SETTLE_REASON_MAX_LENGTH} characters`
			}
		];
	}
	return [];
}

/**
 * `ReasonText` (`apps/matches/schemas.py`), for an organizer's correction and void of an Event's
 * match: control characters first, then a blank reason, then a long one, in the backend's words.
 */
export function organizerReasonIssues(body: unknown): FieldIssue[] {
	if (!isObject(body)) return matchCreateIssues(body);
	const field = 'body.reason';
	const { reason } = body;
	if (typeof reason !== 'string') return reasonIssues(reason);
	// Cc (but line breaks and tabs) and Cs.
	if (/[\p{Cc}\p{Cs}]/u.test(reason.replaceAll(/[\n\r\t]/g, ''))) {
		return [{ field, code: 'invalid', message: 'The reason has a character not allowed.' }];
	}
	if (reason.trim() === '') return [{ field, code: 'blank', message: 'Give a reason.' }];
	if ([...reason].length > SETTLE_REASON_MAX_LENGTH) {
		const message = `Enter a reason of at most ${SETTLE_REASON_MAX_LENGTH} characters.`;
		return [{ field, code: 'too_long', message }];
	}
	return [];
}

/**
 * Issues in the shape of `DisputeCorrectionIn` for `correct_event_match` and
 * `correct_disputed_void`.
 */
export function eventCorrectionIssues(body: unknown): FieldIssue[] {
	const issues = matchCreateIssues(body);
	return isObject(body) ? [...issues, ...organizerReasonIssues(body)] : issues;
}

/** Issues in the shape of `VoidDisputeResolutionIn`: a listed outcome and a reason. */
export function voidResolutionIssues(body: unknown): FieldIssue[] {
	if (!isObject(body)) return matchCreateIssues(body);
	const issues: FieldIssue[] = [];
	if (body.outcome === undefined) issues.push(missing('body.outcome'));
	else if (!VOID_RESOLUTIONS.includes(body.outcome as never)) {
		issues.push(enumIssue('body.outcome', VOID_RESOLUTIONS));
	}
	return [...issues, ...organizerReasonIssues(body)];
}

/** Issues in the shape of `DisputeResolutionIn`: a listed outcome and a reason. */
export function disputeResolutionIssues(body: unknown): FieldIssue[] {
	if (!isObject(body)) return matchCreateIssues(body);
	const issues: FieldIssue[] = [];
	if (body.outcome === undefined) issues.push(missing('body.outcome'));
	else if (!DISPUTE_OUTCOMES.includes(body.outcome as never)) {
		issues.push(enumIssue('body.outcome', DISPUTE_OUTCOMES));
	}
	return [...issues, ...reasonIssues(body.reason)];
}

/** Issues in the shape of `DisputeCorrectionIn`: `MatchCreateIn`'s fields and a reason. */
export function disputeCorrectionIssues(body: unknown): FieldIssue[] {
	const issues = matchCreateIssues(body);
	if (!isObject(body)) return issues;
	return [...issues, ...reasonIssues(body.reason)];
}

/** The upload's form, once its schema passed. */
export type ResultsUploadForm = {
	file: File;
	gameTarget: number;
	winBy: number;
	scoreCap: number | null;
	location: string;
};

/**
 * `create_results_file`'s parameters: `file` (required), `game_target` (11, 15 or 21, default 11),
 * `win_by` (1 or 2, default 2), `score_cap` (a whole number, or left out for none) and `location`
 * (at most 200 characters). A stray `players_13_or_older` is ignored. `results-files.ts` compares
 * the cap with the target later, as the backend does.
 */
export function resultsUploadIssues(
	form: FormData
): { ok: true; value: ResultsUploadForm } | { ok: false; issues: FieldIssue[] } {
	const issues: FieldIssue[] = [];
	const required = (field: string) =>
		issues.push({ field: `form.${field}`, code: 'missing', message: 'Field required' });
	const file = form.get('file');
	if (!(file instanceof File)) required('file');
	const rawTarget = form.get('game_target');
	const gameTarget = typeof rawTarget === 'string' ? Number(rawTarget) : 11;
	if (!(GAME_TARGETS as readonly number[]).includes(gameTarget)) {
		issues.push({
			field: 'form.game_target',
			code: 'invalid_choice',
			message: 'Input should be 11, 15 or 21'
		});
	}
	const rawWinBy = form.get('win_by');
	const winBy = typeof rawWinBy === 'string' ? Number(rawWinBy) : DEFAULT_WIN_BY;
	if (!(WIN_BY_VALUES as readonly number[]).includes(winBy)) {
		issues.push(enumIssue('form.win_by', WIN_BY_VALUES));
	}
	const rawCap = form.get('score_cap');
	const scoreCap = typeof rawCap === 'string' ? Number(rawCap) : null;
	if (typeof rawCap === 'string' && !/^-?\d+$/.test(rawCap)) {
		issues.push({
			field: 'form.score_cap',
			code: 'int_parsing',
			message: 'Input should be a valid integer, unable to parse string as an integer'
		});
	}
	const rawLocation = form.get('location');
	const location = typeof rawLocation === 'string' ? rawLocation : '';
	if (location.length > RESULTS_LOCATION_MAX) {
		issues.push({
			field: 'form.location',
			code: 'string_too_long',
			message: `String should have at most ${RESULTS_LOCATION_MAX} characters`
		});
	}
	if (issues.length > 0) return { ok: false, issues };
	return { ok: true, value: { file: file as File, gameTarget, winBy, scoreCap, location } };
}

/** Shared with the backend's `apps/clubs/schemas.py`: fixed texts, never the value sent. */
const NAME_REQUIRED = 'Enter a name.';
export const ORGANIZER_NAME_MAX_LENGTH = 200;
const NAME_TOO_LONG = `Keep the name to ${ORGANIZER_NAME_MAX_LENGTH} characters or fewer.`;
const CONTROL_CHARACTER = 'Remove control or invalid characters.';

/** Control characters and lone surrogates (`Cc`, `Cs`), which the backend refuses in a name. */
// eslint-disable-next-line no-control-regex
const REFUSED = /[\u0000-\u001f\u007f-\u009f\ud800-\udfff]/;

/** As `apps/partners/grants.py` has it: never the value sent, and never which rule refused it. */
export const UNKNOWN_APPLICATION_MESSAGE =
	'No partner application with this client ID can be granted.';
const CLIENT_ID_MAX_LENGTH = 255;

/** `ApplicationGrantIn`: `application`, 1 to 255 printable characters. */
export function applicationGrantIssues(body: unknown): FieldIssue[] {
	const field = 'body.application';
	const value = isObject(body) ? body.application : undefined;
	if (value === undefined) return [missing(field)];
	const printable =
		typeof value === 'string' &&
		value.length > 0 &&
		value.length <= CLIENT_ID_MAX_LENGTH &&
		!REFUSED.test(value);
	return printable ? [] : [{ field, code: 'invalid', message: UNKNOWN_APPLICATION_MESSAGE }];
}

/** An organizer's or a club's name: 1 to 200 trimmed characters, no controls. */
function nameIssues(name: unknown): FieldIssue[] {
	const field = 'body.name';
	if (name === undefined) return [missing(field)];
	if (typeof name !== 'string') return [{ field, code: 'string_type', message: 'Enter text.' }];
	if (!name.trim()) return [{ field, code: 'required', message: NAME_REQUIRED }];
	if (name.trim().length > ORGANIZER_NAME_MAX_LENGTH) {
		return [{ field, code: 'too_long', message: NAME_TOO_LONG }];
	}
	if (!REFUSED.test(name.trim())) return [];
	return [{ field, code: 'invalid_characters', message: CONTROL_CHARACTER }];
}

/** `OrganizerCreateIn` and `OrganizerUpdateIn`: `name` only. */
export function organizerCreateIssues(body: unknown): FieldIssue[] {
	if (!isObject(body)) {
		return [
			{
				field: 'body',
				code: 'model_attributes_type',
				message: 'Input should be a valid dictionary or object to extract fields from'
			}
		];
	}
	const issues: FieldIssue[] = [];
	for (const key of Object.keys(body)) {
		if (key !== 'name') {
			issues.push({
				field: `body.${key}`,
				code: 'extra_forbidden',
				message: 'Extra inputs are not permitted'
			});
		}
	}
	return [...issues, ...nameIssues(body.name)];
}

/** `MemberRole`, as the schema lists it. `schema-drift.test.ts` pins `MEMBER_ROLES`. */
const roleIssues = (role: unknown): FieldIssue[] => {
	if (role === undefined) return [missing('body.role')];
	return MEMBER_ROLES.includes(role as never) ? [] : [enumIssue('body.role', MEMBER_ROLES)];
};

/** The body's own issues, then one for each field the schema does not have. */
function closedBody(
	body: unknown,
	fields: readonly string[],
	issuesOf: (body: Record<string, unknown>) => FieldIssue[]
): FieldIssue[] {
	if (!isObject(body)) {
		return [
			{
				field: 'body',
				code: 'model_attributes_type',
				message: 'Input should be a valid dictionary or object to extract fields from'
			}
		];
	}
	const extra = Object.keys(body)
		.filter((key) => !fields.includes(key))
		.map((key) => ({
			field: `body.${key}`,
			code: 'extra_forbidden',
			message: 'Extra inputs are not permitted'
		}));
	return [...issuesOf(body), ...extra];
}

const oneReasonOf =
	(reasons: readonly string[]) =>
	(body: unknown): FieldIssue[] =>
		closedBody(body, ['reason'], ({ reason }) => {
			if (reason === undefined) return [missing('body.reason')];
			return reasons.includes(reason as never) ? [] : [enumIssue('body.reason', reasons)];
		});

/** `ClubReportIn` and `ClubPictureReportIn`: one listed reason, and no other field. */
export const clubReportIssues = oneReasonOf(CLUB_REPORT_REASONS);
export const clubPictureReportIssues = oneReasonOf(CLUB_PICTURE_REPORT_REASONS);

/** `OrganizerListingIn`: `listed`, a JSON boolean and nothing that only looks like one. */
export const organizerListingIssues = (body: unknown): FieldIssue[] =>
	closedBody(body, ['listed'], ({ listed }) => {
		const field = 'body.listed';
		if (listed === undefined) return [missing(field)];
		if (typeof listed === 'boolean') return [];
		return [{ field, code: 'bool_type', message: 'Input should be a valid boolean' }];
	});

/** An invite's address, by the account email rules. Never the value sent. */
function inviteEmailIssues(email: unknown): FieldIssue[] {
	const field = 'body.email';
	if (email === undefined) return [missing(field)];
	if (typeof email !== 'string') return [{ field, code: 'string_type', message: 'Enter text.' }];
	if (!emailError(normalizeEmail(email))) return [];
	return [{ field, code: 'invalid_email', message: 'Enter a valid email address.' }];
}

/** `OrganizerInviteIn`: an address and a role. */
export const organizerInviteIssues = (body: unknown): FieldIssue[] =>
	closedBody(body, ['email', 'role'], ({ email, role }) => [
		...inviteEmailIssues(email),
		...roleIssues(role)
	]);

/** `ClubInviteIn`. */
export const clubInviteIssues = (body: unknown): FieldIssue[] =>
	closedBody(body, ['email'], ({ email }) => inviteEmailIssues(email));

/** A club's city or region (`_place`): up to 100 trimmed characters, empty allowed. */
export const CLUB_PLACE_MAX_LENGTH = 100;
function placeIssues(label: 'city' | 'region', value: unknown): FieldIssue[] {
	const field = `body.${label}`;
	if (value === undefined) return [];
	if (typeof value !== 'string') return [{ field, code: 'string_type', message: 'Enter text.' }];
	if (value.trim().length > CLUB_PLACE_MAX_LENGTH) {
		const message = `Keep the ${label} to ${CLUB_PLACE_MAX_LENGTH} characters or fewer.`;
		return [{ field, code: 'too_long', message }];
	}
	if (!REFUSED.test(value.trim())) return [];
	return [{ field, code: 'invalid_characters', message: CONTROL_CHARACTER }];
}

const CLUB_FIELDS = ['name', 'city', 'region'] as const;

/** `ClubCreateIn`: a name, and an optional city and region. */
export const clubCreateIssues = (body: unknown): FieldIssue[] =>
	closedBody(body, CLUB_FIELDS, ({ name, city, region }) => [
		...nameIssues(name),
		...placeIssues('city', city),
		...placeIssues('region', region)
	]);

/** `ClubUpdateIn`: the create's rules for what is sent. Left out or null is not changed. */
export const clubUpdateIssues = (body: unknown): FieldIssue[] =>
	closedBody(body, CLUB_FIELDS, ({ name, city, region }) => [
		...(name == null ? [] : nameIssues(name)),
		...placeIssues('city', city ?? undefined),
		...placeIssues('region', region ?? undefined)
	]);

/** `ClubOrganizerGrantIn`: any text, since a bad code is the same 404 as an unknown one. */
export const clubOrganizerGrantIssues = (body: unknown): FieldIssue[] =>
	closedBody(body, ['organizer'], ({ organizer }) => {
		const field = 'body.organizer';
		if (organizer === undefined) return [missing(field)];
		if (typeof organizer === 'string') return [];
		return [{ field, code: 'string_type', message: 'Input should be a valid string' }];
	});

/** `OrganizerMemberRoleIn`. */
export const organizerMemberRoleIssues = (body: unknown): FieldIssue[] =>
	closedBody(body, ['role'], ({ role }) => roleIssues(role));

/** `OrganizerInviteAcceptIn` and `ClubInviteAcceptIn`: any text, since a bad key is the same 404 as an unknown one. */
export const organizerInviteAcceptIssues = (body: unknown): FieldIssue[] =>
	closedBody(body, ['key'], ({ key }) => {
		if (key === undefined) return [missing('body.key')];
		if (typeof key === 'string') return [];
		return [{ field: 'body.key', code: 'string_type', message: 'Input should be a valid string' }];
	});
