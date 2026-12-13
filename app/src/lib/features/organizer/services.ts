/**
 * The organizer's Event operations (`/api/v1/organizer/events`), the club grants an admin
 * reads for the club picker, and the CSV results files (`create_results_file`,
 * `get_results_file`), the Event's matches (the list, add, correct and void), and the platforms that
 * may act for an organizer. Each throws an `AppError` when it fails.
 *
 * Display only: the backend decides who may manage an Event. A 403 on create, or a 404 on a
 * change or delete, may mean the account lost its membership or authority, so those read the
 * memberships again (`loadAccountState`) before they throw. A removed member then loses the area.
 */
import {
	api as appApi,
	isAgreementsRequired,
	isAppError,
	unwrap,
	type ApiOption,
	type OpenComponents,
	type OpenPaths,
	type ReauthMethod
} from '#lib/api/index.js';
import {
	toEventMatchPage,
	toMatch,
	toOrganizerEvent,
	toOrganizerEventPage,
	toResultsFile,
	type EventCreateBody,
	type EventMatch,
	type EventMatchPage,
	type GameTarget,
	type Match,
	type MatchCode,
	type MatchInput,
	type OrganizerEvent,
	type OrganizerEventPage,
	type ResultsFile
} from '#lib/domain/index.js';
import { loadAccountState, session, withReauth } from '#lib/features/auth/index.js';
import { matchCache, needsYou } from '#lib/features/matches/index.js';
import { matchBody } from '#lib/features/record-match/index.js';

/** How many Events one page shows, the API's default. */
export const EVENTS_PAGE_SIZE = 20;

/** The fields a change may send: only those that changed. Never null. */
export type EventChanges = OpenComponents['schemas']['EventUpdateIn'];

/** A club that allows the organizer to name it, as the club picker shows it. */
export type ClubGrant = { club: string; name: string; city: string; region: string };

/**
 * Reads the memberships again when `error` is `status`, then throws it. Not for the agreements
 * hold, which says nothing about memberships.
 */
async function refreshOn(status: number, error: unknown, options: ApiOption): Promise<never> {
	const changed = isAppError(error) && error.status === status && !isAgreementsRequired(error);
	if (changed) await loadAccountState(options);
	throw error;
}

/** One page of the account's Events, newest start date first, as the API orders them. */
export async function listOrganizerEvents(
	offset: number,
	{ limit = EVENTS_PAGE_SIZE, api = appApi }: ApiOption & { limit?: number } = {}
): Promise<OrganizerEventPage> {
	const page = await unwrap(
		api.open.GET('/api/v1/organizer/events', { params: { query: { limit, offset } } })
	);
	return toOrganizerEventPage(page);
}

export async function createOrganizerEvent(
	body: EventCreateBody,
	options: ApiOption = {}
): Promise<OrganizerEvent> {
	const { api = appApi } = options;
	try {
		return toOrganizerEvent(await unwrap(api.open.POST('/api/v1/organizer/events', { body })));
	} catch (error) {
		return refreshOn(403, error, options);
	}
}

export async function updateOrganizerEvent(
	code: string,
	changes: EventChanges,
	options: ApiOption = {}
): Promise<OrganizerEvent> {
	const { api = appApi } = options;
	try {
		const dto = await unwrap(
			api.open.PATCH('/api/v1/organizer/events/{code}', {
				params: { path: { code } },
				body: changes
			})
		);
		return toOrganizerEvent(dto);
	} catch (error) {
		return refreshOn(404, error, options);
	}
}

export async function deleteOrganizerEvent(code: string, options: ApiOption = {}): Promise<void> {
	const { api = appApi } = options;
	try {
		await unwrap(
			api.open.DELETE('/api/v1/organizer/events/{code}', { params: { path: { code } } })
		);
	} catch (error) {
		await refreshOn(404, error, options);
	}
}

/** The clubs that allow the organizer to name them. Only an admin with two-factor may read it. */
export async function listClubGrants(
	organizer: string,
	{ api = appApi }: ApiOption = {}
): Promise<ClubGrant[]> {
	const grants = await unwrap(
		api.open.GET('/api/v1/organizer/organizers/{code}/club-grants', {
			params: { path: { code: organizer } }
		})
	);
	return grants.map(({ club, name, city, region }) => ({ club, name, city, region }));
}

/**
 * The account that sent a call is no longer the one signed in here (another account signed in,
 * or this one signed out) by the time its answer, or its refusal, came back. The answer is not
 * the new account's: callers drop it, with no state change and no navigation.
 */
export class AccountChanged extends Error {
	constructor() {
		super('Another account signed in before the answer came back.');
		this.name = 'AccountChanged';
	}
}

/**
 * Runs `call` for the account signed in now, and drops its outcome if that changed meanwhile.
 * `call` gets the same check, to skip work for an account that is gone.
 */
async function forThisAccount<T>(call: (changed: () => boolean) => Promise<T>): Promise<T> {
	const sentBy = session.email;
	const changed = () => session.status !== 'signed_in' || session.email !== sentBy;
	try {
		const result = await call(changed);
		if (changed()) throw new AccountChanged();
		return result;
	} catch (error) {
		if (changed() && !(error instanceof AccountChanged)) throw new AccountChanged();
		throw error;
	}
}

/** The account's membership of an organizer, as `create_organizer` and the memberships list give it. */
export type OrganizerMembershipOut = OpenComponents['schemas']['OrganizerMembershipOut'];

/**
 * `create_organizer`: a new, unverified organizer with the signed-in account as its only admin.
 * The backend decides who may create one (a verified email, and a limit per account). On success
 * the memberships are read again, so the nav and the Events page know about it. Throws
 * `AccountChanged` when another account signed in before the answer came back.
 */
export async function createOrganizer(
	name: string,
	options: ApiOption = {}
): Promise<OrganizerMembershipOut> {
	const { api = appApi } = options;
	return forThisAccount(async (changed) => {
		const created = await unwrap(api.open.POST('/api/v1/organizer/organizers', { body: { name } }));
		if (!changed()) await loadAccountState(options);
		return created;
	});
}

// Verification requests (`/organizer/verification/[code]`, #424)

/** The form `request_organizer_verification` and `update_organizer_verification_request` take. */
export type VerificationBody = OpenComponents['schemas']['OrganizerVerificationRequestIn'];
type ChecksDto = OpenComponents['schemas']['OrganizerVerificationChecksOut'];
export type CheckState = ChecksDto['domain_check'];

/** The open request as the API shows it: its checks, the value to publish and the question. */
export type VerificationRequest = {
	organizer: string;
	createdAt: string;
	domainCheck: CheckState;
	domainCheckedAt: string | null;
	listingCheck: CheckState;
	listingsCheckedAt: string | null;
	dnsRecordName: string;
	expectedValue: string;
	wellKnownPath: string;
	question: { note: string; askedAt: string; answerBy: string } | null;
};

function toVerificationRequest(dto: ChecksDto): VerificationRequest {
	return {
		organizer: dto.organizer,
		createdAt: dto.created_at,
		domainCheck: dto.domain_check,
		domainCheckedAt: dto.domain_checked_at,
		listingCheck: dto.listing_check,
		listingsCheckedAt: dto.listings_checked_at,
		dnsRecordName: dto.dns_record_name,
		expectedValue: dto.expected_value,
		wellKnownPath: dto.well_known_path,
		question: dto.question
			? {
					note: dto.question.note,
					askedAt: dto.question.asked_at,
					answerBy: dto.question.answer_by
				}
			: null
	};
}

/** The open request, or null when none is open (404). Throws `AccountChanged` as the others do. */
export async function getVerificationRequest(
	organizer: string,
	{ api = appApi }: ApiOption = {}
): Promise<VerificationRequest | null> {
	return forThisAccount(async () => {
		try {
			return toVerificationRequest(
				await unwrap(
					api.open.GET('/api/v1/organizer/organizers/{code}/verification-request', {
						params: { path: { code: organizer } }
					})
				)
			);
		} catch (error) {
			if (isAppError(error) && error.status === 404) return null;
			throw error;
		}
	});
}

/** Starts the checks again. They run in the background: read the request again soon after. */
export async function checkVerificationRequest(
	organizer: string,
	{ api = appApi }: ApiOption = {}
): Promise<VerificationRequest> {
	return forThisAccount(async () =>
		toVerificationRequest(
			await unwrap(
				api.open.POST('/api/v1/organizer/organizers/{code}/verification-request/checks', {
					params: { path: { code: organizer } }
				})
			)
		)
	);
}

/** An organizer admin sends or answers with a recent two-factor step: `withReauth` asks for it. */
function stepUp(): ReauthMethod[] {
	return session.mfaEnrolled === false ? ['password'] : ['code'];
}

/**
 * `request_organizer_verification`. Needs a recent two-factor step, so it runs through
 * `withReauth`. Throws `ReauthCancelled` on Cancel, an `AppError` otherwise and `AccountChanged`
 * when another account signed in meanwhile. On success the memberships are read again, so the
 * Events page knows the request is open.
 */
export async function requestVerification(
	organizer: string,
	body: VerificationBody,
	options: ApiOption = {}
): Promise<void> {
	const { api = appApi } = options;
	return forThisAccount(async (changed) => {
		await withReauth(
			() =>
				unwrap(
					api.open.POST('/api/v1/organizer/organizers/{code}/verification-request', {
						params: { path: { code: organizer } },
						body
					})
				),
			{ only: stepUp() }
		);
		if (!changed()) await loadAccountState(options);
	});
}

/** `update_organizer_verification_request`: the answer is the whole form again. */
export async function answerVerification(
	organizer: string,
	body: VerificationBody,
	options: ApiOption = {}
): Promise<VerificationRequest> {
	const { api = appApi } = options;
	return forThisAccount(async () =>
		toVerificationRequest(
			await withReauth(
				() =>
					unwrap(
						api.open.PATCH('/api/v1/organizer/organizers/{code}/verification-request', {
							params: { path: { code: organizer } },
							body
						})
					),
				{ only: stepUp() }
			)
		)
	);
}

// An organizer's platforms (`/organizer/platforms/[code]`, #519, backend ADR 0118)

/** A platform the organizer owns or granted access: its client ID, name, relation and status. */
export type OrganizerPlatform = OpenComponents['schemas']['OrganizerApplicationOut'];

/**
 * What the organizer owns, then what it granted, in the backend's order. A 404 reads the
 * memberships again first, as a removed member gets one. Throws `AccountChanged` as the others do.
 */
export async function listOrganizerPlatforms(
	organizer: string,
	options: ApiOption = {}
): Promise<OrganizerPlatform[]> {
	const { api = appApi } = options;
	return forThisAccount(async (changed) => {
		try {
			return await unwrap(
				api.open.GET('/api/v1/organizer/organizers/{code}/partner-applications', {
					params: { path: { code: organizer } }
				})
			);
		} catch (error) {
			if (changed()) throw error;
			return refreshOn(404, error, options);
		}
	});
}

/**
 * Sends a change of the organizer's grants. It needs a recent two-factor step, so it runs through
 * `withReauth`. Throws `ReauthCancelled` on Cancel, `AccountChanged` when another account signed in
 * meanwhile, and an `AppError` otherwise. A 404 reads the memberships again first, as the account
 * may not be an admin any more, or the organizer not verified.
 */
async function changeGrants<T>(send: () => Promise<T>, options: ApiOption): Promise<T> {
	return forThisAccount(async (changed) => {
		try {
			return await withReauth(send, { only: stepUp() });
		} catch (error) {
			if (changed()) throw error;
			return refreshOn(404, error, options);
		}
	});
}

/** `grant_organizer_application`: the platform may act for the organizer at once. Gives its row. */
export async function grantPlatform(
	organizer: string,
	application: string,
	options: ApiOption = {}
): Promise<OrganizerPlatform> {
	const { api = appApi } = options;
	return changeGrants(
		() =>
			unwrap(
				api.open.POST('/api/v1/organizer/organizers/{code}/application-grants', {
					params: { path: { code: organizer } },
					body: { application }
				})
			),
		options
	);
}

/**
 * `remove_organizer_application_grant`. A 404 can mean that the grant is gone already or that the
 * account may not remove it: read the list to tell.
 */
export async function removePlatformGrant(
	organizer: string,
	application: string,
	options: ApiOption = {}
): Promise<void> {
	const { api = appApi } = options;
	await changeGrants(
		() =>
			unwrap(
				api.open.DELETE('/api/v1/organizer/organizers/{code}/application-grants/{application}', {
					params: { path: { code: organizer, application } }
				})
			),
		options
	);
}

/** A club's public profile by its code, or null for an unknown code (404). */
export async function lookupClub(
	code: string,
	{ api = appApi }: ApiOption = {}
): Promise<ClubGrant | null> {
	try {
		const club = await unwrap(api.open.GET('/api/v1/clubs/{code}', { params: { path: { code } } }));
		return { club: club.club, name: club.name, city: club.city, region: club.region };
	} catch (error) {
		if (isAppError(error) && error.status === 404) return null;
		throw error;
	}
}

/** The Event lookup reads pages this size, at most this many, as `findOrganizerDispute` does. */
const LOOKUP_PAGE = 100;
const LOOKUP_MAX_PAGES = 10;

/** An OPEN code compared as the backend compares it: any case, with or without hyphens. */
const looseCode = (code: string): string => code.toUpperCase().replaceAll('-', '');

/**
 * One of the account's Events, by its code, or null when the list doesn't have it. There is no
 * single-Event read, so this pages the list: at most 10 pages of 100. Throws `AccountChanged`
 * when another account signed in before it finished.
 */
export async function findOrganizerEvent(
	code: string,
	{ api = appApi }: ApiOption = {}
): Promise<OrganizerEvent | null> {
	const wanted = looseCode(code);
	return forThisAccount(async () => {
		for (let pages = 0; pages < LOOKUP_MAX_PAGES; pages++) {
			const offset = pages * LOOKUP_PAGE;
			const page = await listOrganizerEvents(offset, { limit: LOOKUP_PAGE, api });
			const found = page.items.find((event) => looseCode(event.code) === wanted);
			if (found) return found;
			if (page.items.length === 0 || offset + page.items.length >= page.count) return null;
		}
		return null;
	});
}

// An Event's matches (backend ADR 0126 and 0130, plan `organizer-event-matches`)

/** How many of an Event's matches one page shows, the API's default. */
export const EVENT_MATCHES_PAGE_SIZE = 20;

/**
 * One page of an Event's matches, in any status, newest first. A 404 reads the memberships again
 * first, as a removed member gets one. Throws `AccountChanged` when another account signed in
 * before the answer came back.
 */
export async function listEventMatches(
	event: string,
	offset: number,
	{ limit = EVENT_MATCHES_PAGE_SIZE, ...options }: ApiOption & { limit?: number } = {}
): Promise<EventMatchPage> {
	const { api = appApi } = options;
	return forThisAccount(async (changed) => {
		try {
			return toEventMatchPage(
				await unwrap(
					api.open.GET('/api/v1/organizer/events/{code}/matches', {
						params: { path: { code: event }, query: { limit, offset } }
					})
				)
			);
		} catch (error) {
			if (changed()) throw error;
			return refreshOn(404, error, options);
		}
	});
}

/**
 * One of an Event's matches, by its code, or null when the list doesn't have it. There is no
 * single read for an organizer, so this pages the list, at most 10 pages of 100.
 */
export async function findEventMatch(
	event: string,
	code: string,
	options: ApiOption = {}
): Promise<EventMatch | null> {
	const wanted = looseCode(code);
	return forThisAccount(async () => {
		for (let pages = 0; pages < LOOKUP_MAX_PAGES; pages++) {
			const offset = pages * LOOKUP_PAGE;
			const page = await listEventMatches(event, offset, { limit: LOOKUP_PAGE, ...options });
			const found = page.items.find((match) => looseCode(match.code) === wanted);
			if (found) return found;
			if (page.items.length === 0 || offset + page.items.length >= page.count) return null;
		}
		return null;
	});
}

/**
 * Keeps the member's own matches current after a change: `/matches/{code}` starts from the match
 * cache, and the bell counts `needsYou`. `match` is the answer, and `changed` the match that was
 * voided or replaced. A match the member did not play in is not kept: it is not one of their own.
 */
function noteOwnMatches(match: Match, changed: MatchCode = match.code): void {
	matchCache.forget(changed);
	const played = match.viewerSide !== null;
	if (played) matchCache.remember(match);
	// A correction has a new code, and it or a void can end the hold on another match. A correction
	// that leaves the member out does not say if they played in the match it replaced.
	if (played || changed !== match.code) void needsYou.refresh();
}

/**
 * The backend refused a change because the match is not what the app thought: already voided (409
 * `conflict`), or not the member's to change (404). Its copy goes, and the bell's list is read again.
 */
function dropOwnCopy(code: MatchCode, error: unknown): void {
	if (!isAppError(error) || isAgreementsRequired(error)) return;
	if (error.code !== 'conflict' && error.status !== 404) return;
	matchCache.forget(code);
	void needsYou.refresh();
}

/**
 * Sends a change of an Event's match. It needs a recent two-factor step, so it runs through
 * `withReauth`, which asks for one and sends once more. Throws `ReauthCancelled` on Cancel,
 * `AccountChanged` when another account signed in meanwhile, and an `AppError` otherwise. A 404
 * reads the memberships again first. `target` is the match it corrects or voids, null when it adds
 * one. An add refused because of the trial reads the memberships again too, once, so the Event page
 * stops offering one.
 */
async function changeEventMatch<T>(
	target: MatchCode | null,
	send: () => Promise<T>,
	options: ApiOption
): Promise<T> {
	return forThisAccount(async (changed) => {
		try {
			return await withReauth(send, { only: stepUp() });
		} catch (error) {
			// The memberships of an account that is gone are not worth reading.
			if (changed()) throw error;
			if (target) dropOwnCopy(target, error);
			const inTrial = isAppError(error) && error.code === 'organizer_trial';
			if (!target && inTrial) return refreshOn(409, error, options);
			return refreshOn(404, error, options);
		}
	});
}

/**
 * `create_event_match`. `created` is false when the match repeats one that was pending, which the
 * backend then confirmed. That one can be the players' own report, with no Event.
 */
export async function addEventMatch(
	event: string,
	draft: MatchInput,
	options: ApiOption = {}
): Promise<{ match: Match; created: boolean }> {
	const { api = appApi } = options;
	const body = matchBody(draft);
	const answer = await changeEventMatch(
		null,
		async () => {
			let created = true;
			const match = await unwrap(
				api.open
					.POST('/api/v1/organizer/events/{code}/matches', {
						params: { path: { code: event } },
						body
					})
					.then((result) => {
						created = result.response.status === 201;
						return result;
					})
			);
			return { match: toMatch(match), created };
		},
		options
	);
	noteOwnMatches(answer.match);
	return answer;
}

/**
 * `correct_event_match`: voids the match and gives the correction, a new match with a new code. It
 * is confirmed, or pending when the match was. `reason` is kept for good.
 */
export async function correctEventMatch(
	code: MatchCode,
	draft: MatchInput,
	reason: string,
	options: ApiOption = {}
): Promise<Match> {
	const { api = appApi } = options;
	const body = { ...matchBody(draft), reason };
	const send = () =>
		unwrap(
			api.open.POST('/api/v1/organizer/matches/{code}/correction', {
				params: { path: { code } },
				body
			})
		);
	const match = toMatch(await changeEventMatch(code, send, options));
	noteOwnMatches(match, code);
	return match;
}

/** `void_event_match`: gives the match back, voided. `reason` is kept for good. */
export async function voidEventMatch(
	code: MatchCode,
	reason: string,
	options: ApiOption = {}
): Promise<Match> {
	const { api = appApi } = options;
	const send = () =>
		unwrap(
			api.open.POST('/api/v1/organizer/matches/{code}/void', {
				params: { path: { code } },
				body: { reason }
			})
		);
	const match = toMatch(await changeEventMatch(code, send, options));
	noteOwnMatches(match);
	return match;
}

/**
 * The backend took the upload (202), but its answer could not be read. The file is being
 * checked, so it must not be sent again. `code` is the file's code when the answer had one.
 */
export class UploadAccepted extends Error {
	readonly code: string | null;
	constructor(code: string | null) {
		super('The upload was accepted, but its answer could not be read.');
		this.name = 'UploadAccepted';
		this.code = code;
	}
}

/**
 * The file from a 202's text, or `UploadAccepted` when the answer is not what the API promises:
 * not JSON at all (a proxy's page, a cut-off body), or JSON of another shape.
 */
function acceptedFile(text: string): ResultsFile {
	let dto: unknown;
	try {
		dto = JSON.parse(text);
	} catch {
		throw new UploadAccepted(null);
	}
	try {
		return toResultsFile(dto as Parameters<typeof toResultsFile>[0]);
	} catch {
		const code =
			typeof dto === 'object' && dto !== null && 'code' in dto && typeof dto.code === 'string'
				? dto.code
				: null;
		throw new UploadAccepted(code);
	}
}

/** What the upload form sends. `location` empty means none. */
export type ResultsUpload = {
	file: File;
	gameTarget: GameTarget;
	location: string;
};

type UploadPath = OpenPaths['/api/v1/organizer/events/{code}/results-files']['post'];
type UploadFields = UploadPath['requestBody']['content']['multipart/form-data'];

/** The multipart body. The file goes as a file: the generated type writes binary as a string. */
function toFormData(fields: UploadFields, file: File): FormData {
	const form = new FormData();
	form.set('file', file, file.name);
	if (fields.game_target !== undefined) form.set('game_target', String(fields.game_target));
	if (fields.location) form.set('location', fields.location);
	return form;
}

/**
 * Upload a CSV results file for an Event. The backend checks it in the background: this resolves
 * to the file, pending. The upload needs a recent two-factor step, so it runs through
 * `withReauth`, which asks for a code (the password, for an account known to have no two-factor)
 * and sends once more. Throws `ReauthCancelled` on Cancel, an `AppError` otherwise (a 404 reads
 * the memberships again first), and `AccountChanged` when another account signed in meanwhile.
 */
export async function createResultsFile(
	event: string,
	upload: ResultsUpload,
	options: ApiOption = {}
): Promise<ResultsFile> {
	const { api = appApi } = options;
	const only: ReauthMethod[] = session.mfaEnrolled === false ? ['password'] : ['code'];
	const send = async () => {
		const fields: UploadFields = {
			// Replaced by the file itself in `toFormData`.
			file: upload.file.name,
			game_target: upload.gameTarget,
			location: upload.location
		};
		// The upload client: a large file on a slow uplink takes longer than the usual timeout. The
		// answer is read as text, so a 202 the app can't parse is still seen as taken. The status is
		// noted before the body is read: a 2xx whose body then fails to arrive is taken too.
		// Every answer of this call, the CSRF middleware's resend included, goes through this fetch.
		let taken = false;
		const noteStatus = async (request: Request): Promise<Response> => {
			const response = await api.uploadFetch(request);
			if (response.ok) taken = true;
			return response;
		};
		try {
			return await unwrap(
				api.upload.POST('/api/v1/organizer/events/{code}/results-files', {
					params: { path: { code: event } },
					body: fields,
					bodySerializer: (body) => toFormData(body, upload.file),
					parseAs: 'text',
					fetch: noteStatus
				})
			);
		} catch (error) {
			if (taken) throw new UploadAccepted(null);
			throw error;
		}
	};
	return forThisAccount(async (changed) => {
		try {
			return acceptedFile(await withReauth(send, { only }));
		} catch (error) {
			// The memberships of an account that is gone are not worth reading.
			if (changed()) throw error;
			return refreshOn(404, error, options);
		}
	});
}

/** A results file the account uploaded, with its report so far. Anyone else gets a 404. */
export async function getResultsFile(
	code: string,
	{ api = appApi }: ApiOption = {}
): Promise<ResultsFile> {
	return forThisAccount(async () =>
		toResultsFile(
			await unwrap(
				api.open.GET('/api/v1/organizer/results-files/{code}', { params: { path: { code } } })
			)
		)
	);
}
