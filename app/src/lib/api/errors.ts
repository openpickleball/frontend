import type { components } from './generated/allauth';

/** One allauth login flow, such as a pending `verify_email`. */
export type AllauthFlow = components['schemas']['Flow'];

export type AppErrorKind =
	| 'network'
	| 'unauthenticated'
	| 'forbidden'
	| 'csrf'
	| 'not_found'
	| 'conflict'
	| 'duplicate'
	| 'validation'
	| 'throttled'
	| 'server';

/** The fields of an `AppError`, as a plain object. */
export type AppErrorFields = {
	kind: AppErrorKind;
	/** HTTP status, or null for a network failure. */
	status: number | null;
	/** Backend code, such as 'duplicate_match' or 'tie'. Our own code for non-JSON failures. */
	code: string;
	/** Safe to show to a player. */
	message: string;
	/**
	 * Field path to messages. Ninja's `body.games.1` becomes `games.1`; allauth uses `param`.
	 * A key of `body` is a form-level error. `query.` and `path.` prefixes are kept.
	 */
	fields: Record<string, string[]>;
	/**
	 * Field path to the backend's codes, keyed by the same field path as `fields`, such as
	 * `password: ['password_breached']`. Set only when a field has a code.
	 */
	fieldCodes?: Record<string, string[]>;
	/** Whole seconds to wait, from a `Retry-After` header. Unset when there is none. */
	retryAfter?: number;
	/** Set on an allauth 401: the flows still pending, such as `verify_email`. */
	flows?: AllauthFlow[];
	/** Set on a Ninja 409 `duplicate_match` that names the earlier match: its OPEN code. */
	existingCode?: string;
	/** What the call threw when there was no response, kept for logging. Never shown. */
	cause?: unknown;
};

/**
 * The one error type every failed API call becomes. It is a real `Error`, so it has a stack and
 * a name for the console and error reporting. Check for it with `isAppError`, which also accepts
 * a plain object with the same fields (as tests build them).
 */
export class AppError extends Error implements AppErrorFields {
	kind: AppErrorKind;
	status: number | null;
	code: string;
	fields: Record<string, string[]>;
	declare flows?: AllauthFlow[];
	declare existingCode?: string;
	declare fieldCodes?: Record<string, string[]>;
	declare retryAfter?: number;

	constructor(fields: AppErrorFields) {
		super(fields.message, fields.cause === undefined ? undefined : { cause: fields.cause });
		this.name = 'AppError';
		this.kind = fields.kind;
		this.status = fields.status;
		this.code = fields.code;
		this.fields = fields.fields;
		if (fields.flows) this.flows = fields.flows;
		if (fields.existingCode) this.existingCode = fields.existingCode;
		if (fields.fieldCodes) this.fieldCodes = fields.fieldCodes;
		if (fields.retryAfter !== undefined) this.retryAfter = fields.retryAfter;
	}
}

/**
 * What a player reads for each kind: what happened and what to do next. Only `validation` and
 * `duplicate` show the backend's own text, because it names the field or the match. Every other
 * kind uses these, so a player never sees text such as "Internal".
 */
const MESSAGES: Record<AppErrorKind, string> = {
	network: "We can't reach the server. Check your connection and try again.",
	unauthenticated: "You're not signed in. Sign in, then try again.",
	// Most 403s are a match permission refusal. `POST me/player` also sends one for an unverified
	// email; `MyCode` shows its own copy for that one, not this message.
	forbidden: "You can't do that. Only the players in a match can change it.",
	csrf: 'Your session check failed. Reload the page, then try again.',
	not_found: "We can't find that. Check the link, or go back to your matches.",
	conflict: "That can't be done right now. Reload the page to see the latest, then try again.",
	duplicate: 'That has already been recorded.',
	validation: 'Please check the highlighted fields.',
	throttled: 'Too many attempts. Wait a moment and try again.',
	server: 'Something went wrong on our side. Wait a moment, then try again.'
};

/** A validation error with no field to highlight. */
const FORM_MESSAGE = "Something you entered wasn't accepted. Check it and try again.";

/** A request that got no answer in time. */
const TIMEOUT_MESSAGE =
	'The server is taking too long to answer. Check your connection and try again.';

/**
 * The older form of allauth's sign-in lockout: a 400 with this code. The backend's lockout is now
 * a bare 429 (backend ADR 0047), but this code is still handled. It is a `throttled` error, with
 * allauth's own text, which says it was the sign-ins.
 */
const LOGIN_LOCKOUT = 'too_many_login_attempts';

/**
 * allauth's 409 when removing a two-factor method would leave an organizer with no admin who has
 * two-factor (backend ADR 0057). Its fixed text says what to do, so it is shown as it is.
 */
export const LAST_MFA_ADMIN = 'last_mfa_admin';
/**
 * allauth's 409 on adding a two-factor method, a passkey included, while the account has an
 * unverified address. Its message says what to do, so it is shown.
 */
export const UNVERIFIED_EMAIL = 'unverified_email';
/** The OPEN API's 409 for a change to a club that OPEN took down. Its message says so, so it is shown. */
export const CLUB_TAKEN_DOWN = 'club_taken_down';

/**
 * The OPEN API's 403 codes for two-factor (backend ADR 0043). `mfa_required`: the account must
 * have two-factor and has none, or has it and this session did not pass it.
 * `reauthentication_required`: the call needs a recent password or code.
 */
export const MFA_REQUIRED = 'mfa_required';
export const REAUTHENTICATION_REQUIRED = 'reauthentication_required';

/**
 * Our own code for a signed-in account that has to confirm it is them and can't: it has no password
 * and no two-factor, because it signs in with a provider only. allauth answers 401 with no way to
 * reauthenticate. The session is still there, so this never signs anyone out.
 */
export const NO_WAY_TO_CONFIRM = 'no_way_to_confirm';
const NO_WAY_TO_CONFIRM_MESSAGE =
	"Your account has no password, so we can't confirm it's you. Set a password in Password and security, then try again.";

/** The error for `NO_WAY_TO_CONFIRM`. `status` is the backend's, for the refusal it stands for. */
export function noWayToConfirm(status: number, cause?: unknown): AppError {
	return new AppError({
		kind: 'forbidden',
		status,
		code: NO_WAY_TO_CONFIRM,
		message: NO_WAY_TO_CONFIRM_MESSAGE,
		fields: {},
		...(cause === undefined ? {} : { cause })
	});
}

/**
 * Our own code for a change that was not sent, because another account is signed in in this browser
 * by now, from another tab. Nothing reached the backend, so `status` is null.
 */
export const ACCOUNT_CHANGED = 'account_changed';

/** The error for `ACCOUNT_CHANGED`. */
export function accountChanged(): AppError {
	return new AppError({
		kind: 'conflict',
		status: null,
		code: ACCOUNT_CHANGED,
		message: "Another account is signed in now, so this wasn't saved.",
		fields: {}
	});
}

/**
 * The code of the error `withReauth` throws for a refusal right after a reauthentication. It keeps
 * the backend's status, which can be 401, but the session is still there.
 */
export const REAUTH_FAILED_CODE = 'reauthentication_failed';

/** What a player reads for a 403 `mfa_required`, wherever it shows. */
export const MFA_REQUIRED_MESSAGE =
	'This needs two-factor authentication. Set it up or confirm with a code, then try again.';

/**
 * The OPEN API's 403 code for an account held until the player accepts the current Terms of
 * Service or Privacy Policy (backend ADR 0082). The app shows a notice above every page for it.
 */
export const AGREEMENTS_REQUIRED = 'agreements_required';

/** What a player reads for a 403 `agreements_required`, wherever it shows. */
export const AGREEMENTS_REQUIRED_MESSAGE =
	'Accept the updated terms at the top of the page, then try again.';

/**
 * The OPEN API's 403 code for an account that can't be linked to a partner app: no player yet, or a
 * profile that can't be shared (backend ADR 0115). Its message says which, so it is shown.
 */
export const LINK_NOT_ALLOWED = 'link_not_allowed';

/** Our own text for the 403 codes that are not a match permission refusal. */
const FORBIDDEN_MESSAGES: Record<string, string> = {
	[MFA_REQUIRED]: MFA_REQUIRED_MESSAGE,
	[AGREEMENTS_REQUIRED]: AGREEMENTS_REQUIRED_MESSAGE,
	[REAUTHENTICATION_REQUIRED]: "Confirm it's you, then try again."
};

/** The message for an error. `serverText` is the backend's own message, if it sent one. */
function messageFor(
	kind: AppErrorKind,
	code: string,
	fields: Record<string, string[]>,
	serverText?: string
): string {
	if (kind === 'forbidden' && Object.hasOwn(FORBIDDEN_MESSAGES, code))
		return FORBIDDEN_MESSAGES[code];
	if (code === LINK_NOT_ALLOWED && kind === 'forbidden' && serverText) return serverText;
	if (code === LOGIN_LOCKOUT && serverText) return serverText;
	if (code === LAST_MFA_ADMIN && serverText) return serverText;
	if (code === UNVERIFIED_EMAIL && kind === 'conflict' && serverText) return serverText;
	if (code === CLUB_TAKEN_DOWN && serverText) return serverText;
	if ((kind === 'validation' || kind === 'duplicate') && serverText) return serverText;
	if (kind === 'validation' && Object.keys(fields).length === 0) return FORM_MESSAGE;
	return MESSAGES[kind];
}

/**
 * Is this an `AppError`? Also true for a plain object with the same fields, such as one a test
 * builds by hand. Such an object has no stack; `toAppError` turns it into a real `AppError`.
 */
export function isAppError(value: unknown): value is AppError {
	if (value instanceof AppError) return true;
	if (typeof value !== 'object' || value === null) return false;
	const v = value as Record<string, unknown>;
	return (
		typeof v.kind === 'string' &&
		typeof v.code === 'string' &&
		typeof v.message === 'string' &&
		typeof v.fields === 'object' &&
		v.fields !== null &&
		'status' in v
	);
}

/**
 * Did the agreements hold (backend ADR 0082) refuse this call? The account must accept the
 * current Terms of Service or Privacy Policy first. The refusal says nothing else about the
 * account, so a screen shows `AGREEMENTS_REQUIRED_MESSAGE`, not a server or connection problem.
 */
export function isAgreementsRequired(error: unknown): boolean {
	return isAppError(error) && error.status === 403 && error.code === AGREEMENTS_REQUIRED;
}

type Json = Record<string, unknown>;

function isObject(value: unknown): value is Json {
	return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function str(value: unknown): string | undefined {
	return typeof value === 'string' && value !== '' ? value : undefined;
}

/**
 * Is this response a CSRF failure?
 *
 * Ninja answers `403 {"code":"forbidden","message":"CSRF check Failed"}`. allauth's
 * headless views go through Django's CSRF middleware, which answers with an HTML 403
 * page. Any other JSON 403 (a match permission refusal, or `POST me/player` for an email that
 * is not verified) is a plain `forbidden`.
 *
 * `body` is what openapi-fetch hands back: parsed JSON, or the raw text when the body
 * is not JSON.
 */
export function isCsrfFailure(status: number, body: unknown): boolean {
	if (status !== 403) return false;
	if (isObject(body)) return /csrf/i.test(str(body.message) ?? '');
	return typeof body === 'string' && body !== '';
}

function addField(fields: Record<string, string[]>, field: string, message: string): void {
	(fields[field] ??= []).push(message);
}

function codesIfAny(fieldCodes: Record<string, string[]>): Pick<AppErrorFields, 'fieldCodes'> {
	return Object.keys(fieldCodes).length > 0 ? { fieldCodes } : {};
}

/** RFC 9110's IMF-fixdate, such as `Sun, 06 Nov 1994 08:49:37 GMT`: always in GMT. */
const IMF_FIXDATE =
	/^(Mon|Tue|Wed|Thu|Fri|Sat|Sun), \d{2} (Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) \d{4} \d{2}:\d{2}:\d{2} GMT$/;

/**
 * `Retry-After` as whole seconds: delta seconds, or an IMF-fixdate turned into seconds from now
 * (never below 0, rounded up). Undefined for anything else, so a loose or zoneless date is never
 * read in the device's own time zone.
 */
function retryAfterOf(response: Response): number | undefined {
	const value = response.headers.get('Retry-After')?.trim();
	if (!value) return undefined;
	if (/^\d+$/.test(value)) {
		const seconds = Number(value);
		return Number.isSafeInteger(seconds) ? seconds : undefined;
	}
	if (!IMF_FIXDATE.test(value)) return undefined;
	const at = Date.parse(value);
	if (Number.isNaN(at)) return undefined;
	return Math.max(0, Math.ceil((at - Date.now()) / 1000));
}

/**
 * How long to wait, in a few plain words, for a 429's `retryAfter`: "in a minute", "in 20 seconds",
 * "in 5 minutes", "in 2 hours". With no wait known, it is a minute.
 */
export function waitText(seconds: number | null): string {
	if (seconds === null || seconds <= 0) return 'in a minute';
	if (seconds < 45) return `in ${seconds} ${seconds === 1 ? 'second' : 'seconds'}`;
	if (seconds <= 90) return 'in a minute';
	if (seconds <= 3540) return `in ${Math.ceil(seconds / 60)} minutes`;
	const hours = Math.ceil(seconds / 3600);
	return `in ${hours} ${hours === 1 ? 'hour' : 'hours'}`;
}

/**
 * Why a read failed and what to do next, for a page's own failure text. Only a lost connection
 * (`network`, a timeout included) asks the player to check it. A 5xx, and anything else a page has
 * no words of its own for, is a fault on our side.
 */
export function failureAdvice(kind: AppErrorKind | null): string {
	switch (kind) {
		case 'network':
			return 'Check your connection and try again.';
		case 'throttled':
			return 'Too many requests in a short time. Wait a minute, then try again.';
		case 'unauthenticated':
			return MESSAGES.unauthenticated;
		default:
			return MESSAGES.server;
	}
}

/** "We can't load your details right now." and the advice. `what` names it, such as "your details". */
export function loadFailedText(kind: AppErrorKind | null, what: string): string {
	return `We can't load ${what} right now. ${failureAdvice(kind)}`;
}

function stripBody(field: string): string {
	return field.replace(/^body\./, '');
}

function kindForStatus(status: number, body: unknown, code: string): AppErrorKind {
	if (isCsrfFailure(status, body)) return 'csrf';
	if (code === LOGIN_LOCKOUT) return 'throttled';
	switch (status) {
		case 400:
		case 422:
			return 'validation';
		case 401:
		case 410:
			return 'unauthenticated';
		case 403:
			return 'forbidden';
		case 404:
			return 'not_found';
		case 409:
			return code.startsWith('duplicate') ? 'duplicate' : 'conflict';
		case 429:
			return 'throttled';
		default:
			return 'server';
	}
}

/** Ninja: `{code, message, errors: [{field, code, message, existing_code?}]}`. */
function fromNinja(status: number, body: Json): AppError {
	const code = str(body.code) ?? 'error';
	const kind = kindForStatus(status, body, code);
	const fields: Record<string, string[]> = {};
	const fieldCodes: Record<string, string[]> = {};
	let existingCode: string | undefined;
	const items = Array.isArray(body.errors) ? body.errors : [];
	for (const item of items) {
		if (!isObject(item)) continue;
		const field = str(item.field);
		const message = str(item.message);
		const itemCode = str(item.code);
		if (field && message) addField(fields, stripBody(field), message);
		if (field && itemCode) addField(fieldCodes, stripBody(field), itemCode);
		existingCode ??= str(item.existing_code);
	}
	const message = messageFor(kind, code, fields, str(body.message));
	return new AppError({
		kind,
		status,
		code,
		message,
		fields,
		...codesIfAny(fieldCodes),
		...(existingCode ? { existingCode } : {})
	});
}

function codeForStatus(status: number): string {
	if (status === 401) return 'unauthenticated';
	if (status === 410) return 'session_gone';
	if (status === 429) return 'throttled';
	return 'error';
}

/** allauth: `{status, errors: [{code, param, message}]}` or a 401 `{status, data: {flows}, meta}`. */
function fromAllauth(status: number, body: Json): AppError {
	const items = Array.isArray(body.errors) ? body.errors.filter(isObject) : [];
	const first = items[0];
	const code = str(first?.code) ?? codeForStatus(status);
	const kind = kindForStatus(status, body, code);
	const fields: Record<string, string[]> = {};
	const fieldCodes: Record<string, string[]> = {};
	for (const item of items) {
		const param = str(item.param);
		const message = str(item.message);
		const itemCode = str(item.code);
		if (param && message) addField(fields, param, message);
		if (param && itemCode) addField(fieldCodes, param, itemCode);
	}
	const flows =
		isObject(body.data) && Array.isArray(body.data.flows)
			? (body.data.flows as AllauthFlow[])
			: undefined;
	const appError = new AppError({
		kind,
		status,
		code,
		message: messageFor(kind, code, fields, str(first?.message)),
		fields,
		...codesIfAny(fieldCodes),
		...(flows ? { flows } : {})
	});
	const signedIn = isObject(body.meta) && body.meta.is_authenticated === true;
	return status === 401 && signedIn && !reauthFlowsOf(appError) ? noWayToConfirm(status) : appError;
}

function isNinjaBody(body: Json): boolean {
	return typeof body.code === 'string' && typeof body.message === 'string';
}

/**
 * A request that got no answer, because `fetch` itself rejected. The API clients turn that
 * rejection into this error (see `client.ts`), so nothing else is mistaken for it.
 */
export function networkError(cause?: unknown): AppError {
	return new AppError({
		kind: 'network',
		status: null,
		code: 'network_error',
		message: MESSAGES.network,
		fields: {},
		cause
	});
}

/**
 * A request the client gave up on because no answer came in time (see `client.ts`). It is a
 * `network` error, so screens offer to try again, with code `timeout` and its own message.
 */
export function timeoutError(cause?: unknown): AppError {
	return new AppError({
		kind: 'network',
		status: null,
		code: 'timeout',
		message: TIMEOUT_MESSAGE,
		fields: {},
		cause
	});
}

/** A request that was cancelled or timed out on purpose, not lost. */
export function isAbortError(cause: unknown): boolean {
	return cause instanceof Error && (cause.name === 'AbortError' || cause.name === 'TimeoutError');
}

/**
 * Turn a failed call into an `AppError`.
 *
 * Pass what openapi-fetch returned: `error` (parsed JSON, raw text for a non-JSON body,
 * or undefined for an empty one) and `response`. With no `response`, `error` is what the
 * call rejected with. A lost connection already arrives as a `network` AppError. Anything
 * else, such as a 200 that is not JSON (a `SyntaxError`), an aborted request or a bug in a
 * middleware, is not a connection problem, so it is a `server` error with a generic message.
 */
export function toAppError(error: unknown, response?: Response): AppError {
	if (error instanceof AppError) return error;
	if (isAppError(error)) return new AppError(error);
	if (!response) {
		const code =
			error instanceof SyntaxError
				? 'bad_response'
				: isAbortError(error)
					? 'aborted'
					: 'unexpected';
		return new AppError({
			kind: 'server',
			status: null,
			code,
			message: MESSAGES.server,
			fields: {},
			cause: error
		});
	}
	const appError = fromResponse(error, response);
	const retryAfter = retryAfterOf(response);
	if (retryAfter !== undefined) appError.retryAfter = retryAfter;
	return appError;
}

function fromResponse(error: unknown, response: Response): AppError {
	const { status } = response;
	if (isObject(error)) {
		if (isNinjaBody(error)) return fromNinja(status, error);
		if (typeof error.status === 'number') return fromAllauth(status, error);
	}
	// Not JSON (a plain-text 405, Django's HTML 404, a 500), an empty body, or an
	// unknown JSON shape: use a generic message, never the raw body.
	const kind = kindForStatus(status, error, 'non_json');
	const code = kind === 'csrf' ? 'csrf_failed' : status === 429 ? 'throttled' : 'non_json_response';
	return new AppError({ kind, status, code, message: messageFor(kind, code, {}), fields: {} });
}

/** How a player can confirm it is them: a passkey, the password, or a two-factor code. */
export type ReauthMethod = 'passkey' | 'password' | 'code';

/**
 * The ways to reauthenticate that a failed call asks for, or null when it is not a request to
 * reauthenticate. allauth answers 401 with a `reauthenticate` flow (the password) or an
 * `mfa_reauthenticate` flow, whose `types` say what it takes: a passkey (`webauthn`), a code
 * from the app or a recovery code. A flow that names no types takes a code. The OPEN API answers
 * 403 `reauthentication_required`, which the password or a code meets. A passkey comes first,
 * then the password. Whether this browser can use a passkey is for the caller to decide.
 */
export function reauthFlowsOf(error: AppError): ReauthMethod[] | null {
	if (error.status === 403 && error.code === REAUTHENTICATION_REQUIRED) return ['password', 'code'];
	if (error.status !== 401 || !error.flows) return null;
	const ids = new Set(error.flows.map((flow) => flow.id));
	const mfa = error.flows.find((flow) => flow.id === 'mfa_reauthenticate');
	const types: readonly string[] = mfa?.types ?? [];
	const methods: ReauthMethod[] = [];
	if (mfa && types.includes('webauthn')) methods.push('passkey');
	if (ids.has('reauthenticate')) methods.push('password');
	if (mfa && (types.length === 0 || types.some((type) => type !== 'webauthn'))) {
		methods.push('code');
	}
	return methods.length > 0 ? methods : null;
}

/**
 * Does this refusal say that the session ended? A 401 can also ask for a reauthentication, say that
 * one did not work, or say that the account has no way to do it. The session is still there then.
 */
export function endsSession(error: AppError): boolean {
	return (
		error.status === 401 &&
		error.code !== REAUTH_FAILED_CODE &&
		error.code !== NO_WAY_TO_CONFIRM &&
		!reauthFlowsOf(error)
	);
}

/** A kind of two-factor code allauth takes: from the authenticator app, or a recovery code. */
export type ReauthCodeType = 'totp' | 'recovery_codes';

/**
 * The kinds of code a request to reauthenticate takes, from the `types` of allauth's
 * `mfa_reauthenticate` flow. A code from the app when the flow names none. The OPEN API's 403
 * `reauthentication_required` names none either, and allauth's code step takes both.
 */
export function reauthCodeTypesOf(error: AppError): ReauthCodeType[] {
	if (error.status === 403 && error.code === REAUTHENTICATION_REQUIRED) {
		return ['totp', 'recovery_codes'];
	}
	const flow = error.flows?.find((item) => item.id === 'mfa_reauthenticate');
	const types = (flow?.types ?? []).filter(
		(type): type is ReauthCodeType => type === 'totp' || type === 'recovery_codes'
	);
	return types.length > 0 ? types : ['totp'];
}
