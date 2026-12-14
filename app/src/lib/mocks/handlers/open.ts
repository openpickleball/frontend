import { HttpResponse, http as anyHttp } from 'msw';
import { normalizeCode } from '../../domain/codes';
import type { components } from '../../api/generated/open';
import { csrfValid, openHttp as http, readJson, readObject } from '../http';
import { createSchemaIssues, updateSchemaIssues } from '../player-rules';
import { rankingPage, rankingQuery } from '../rankings';
import {
	agreementsRequired,
	cannotSubmit,
	csrfFailed,
	duplicateMatch,
	ninjaError,
	notFound,
	reauthenticationRequiredOpen,
	stateConflict,
	throttled,
	unauthorized,
	validationError
} from '../responses';
import {
	SIGNUP_DETAILS_NOT_FOUND,
	hasMfa,
	type EventResult,
	type LinkAnswer,
	type MockStore,
	type OrganizerChangeResult
} from '../store';
import {
	UNKNOWN_APPLICATION_MESSAGE,
	applicationGrantIssues,
	eventCorrectionIssues,
	eventCreateIssues,
	eventUpdateIssues,
	disputeCorrectionIssues,
	disputeResolutionIssues,
	matchCreateIssues,
	organizerCreateIssues,
	organizerInviteAcceptIssues,
	organizerInviteIssues,
	organizerMemberRoleIssues,
	organizerReasonIssues,
	organizerReportIssues,
	pageQuery,
	pictureReportIssues,
	resultsUploadIssues,
	formatQuery,
	showQuery,
	voidResolutionIssues
} from '../validation';
import { verificationRequestIssues } from '../verification-validation';

type PlayerCreateIn = components['schemas']['PlayerCreateIn'];
type ApplicationGrantIn = components['schemas']['ApplicationGrantIn'];
type EventCreateIn = components['schemas']['EventCreateIn'];
type EventUpdateIn = components['schemas']['EventUpdateIn'];
type PlayerUpdateIn = components['schemas']['PlayerUpdateIn'];
type MatchCreateIn = components['schemas']['MatchCreateIn'];
type OrganizerReportIn = components['schemas']['OrganizerReportIn'];
type PictureReportIn = components['schemas']['PictureReportIn'];
type OrganizerVerificationRequestIn = components['schemas']['OrganizerVerificationRequestIn'];
type OrganizerCreateIn = components['schemas']['OrganizerCreateIn'];
type OrganizerInviteIn = components['schemas']['OrganizerInviteIn'];
type OrganizerInviteAcceptIn = components['schemas']['OrganizerInviteAcceptIn'];
type OrganizerMemberRoleIn = components['schemas']['OrganizerMemberRoleIn'];
type OrganizerUpdateIn = components['schemas']['OrganizerUpdateIn'];
type DisputeResolutionIn = components['schemas']['DisputeResolutionIn'];
type VoidDisputeResolutionIn = components['schemas']['VoidDisputeResolutionIn'];
type DisputeCorrectionIn = components['schemas']['DisputeCorrectionIn'];

/** Fixed texts, as `apps/events/api.py` has them. */
const EVENT_FORBIDDEN = "You may not manage this organizer's events.";
const EVENT_LOCKED = 'This event has matches, so its name and dates cannot change.';
const EVENT_PROTECTED = 'This event has matches or uploads, so it cannot be deleted.';

/**
 * A made-up VAPID public key for `get_push_config`: a P-256 point with no server behind it, so a
 * browser can subscribe with it but no push ever comes.
 */
const MOCK_VAPID_PUBLIC_KEY =
	'BIKseopMjRwI0B-FmHJNmnnYl3mep6n7uLbCmSqp1jQiyTqAtmqT1wIJN0K0G4dBIyIR2EADhEwyCnp52G0cYBU';
/** Fixed texts, as `apps/matches/api.py`, `apps/matches/results_files.py` and `config/auth.py` have them. */
const FILE_TOO_LARGE = 'The file is too large.';
const ORGANIZER_TRIAL =
	'Your organizer is in its trial, or the match was recorded during it, so it cannot be changed here.';
const CHANGE_WINDOW_CLOSED = 'The Event ended more than 30 days ago, so its matches cannot change.';
const STEP_UP = 'Confirm your two-factor method again, then retry.';
const STEP_UP_NO_MFA = 'Confirm your password or a two-factor code again, then retry.';

/**
 * The operations `account_auth_unheld` protects (`config/auth.py`, ADR 0082): they work while an
 * account is held for its agreements. Paths as the generated client sends them.
 */
const UNHELD: readonly { method: string; path: string }[] = [
	{ method: 'GET', path: '/api/v1/accounts/me' },
	{ method: 'DELETE', path: '/api/v1/accounts/me' },
	{ method: 'POST', path: '/api/v1/me/export' },
	{ method: 'POST', path: '/api/v1/me/export/download' },
	{ method: 'GET', path: '/api/v1/accounts/me/agreements' },
	{ method: 'POST', path: '/api/v1/accounts/me/agreements' }
];

function isUnheld(request: Request): boolean {
	const method = request.method.toUpperCase();
	const path = new URL(request.url).pathname.replace(/\/$/, '');
	return UNHELD.some((op) => op.method === method && op.path === path);
}

/** Fixed texts for profile pictures (backend ADR 0107). */
const PICTURE_UPLOAD_FORBIDDEN = "You can't upload a profile picture.";
const PICTURE_TOO_LARGE = 'The picture is too large.';
const PICTURE_NOT_USABLE = 'Upload a JPEG, PNG, or WebP picture.';
const PICTURE_REPORT_EXISTS = "Your earlier report on this player's picture is open.";

/** A refusal after a day's limit, with the seconds to wait. */
function throttledForADay(): Response {
	const refusal = throttled();
	refusal.headers.set('Retry-After', '86400');
	return refusal;
}

/** Fixed texts, as `apps/clubs/self_service.py` has them. */
const ORGANIZER_ADDRESS_NOT_VERIFIED = 'Verify your email address before creating an organizer.';
const ORGANIZER_CREATE_LIMIT_REACHED =
	'This account is already an admin of as many organizers as it may create.';

const INVITE_SENT = 'If the address can be invited, an invite email is on its way.';
/** The 409s of an organizer's name, invites and members, by code. */
const MEMBER_CONFLICTS = {
	name_locked: 'A verified organizer cannot be renamed here. Ask a moderator to unverify it first.',
	open_invites_limit:
		'This organizer has too many open invites. Wait until some are accepted or expire.',
	last_admin: 'An organizer must keep at least one admin with two-factor authentication.',
	admin_account_refused: 'An admin needs an active account with a verified email address.',
	already_member: 'You are already a member of this organizer.'
} as const;

/** A refused change of an organizer's name, invites or members: a 404, or a 409 with its text. */
function memberRefusal(kind: 'not_found' | keyof typeof MEMBER_CONFLICTS): Response {
	return kind === 'not_found' ? notFound() : ninjaError(409, kind, MEMBER_CONFLICTS[kind]);
}

const ALREADY_GRANTED = 'This organizer already owns or granted this partner application.';

/** A refused verification operation, as the backend sends it. */
function verificationRefusal(
	kind: 'mfa_required' | 'not_found' | 'conflict' | 'throttled' | 'validation'
): Response {
	switch (kind) {
		case 'mfa_required':
			return ninjaError(403, 'mfa_required', 'Two-factor authentication is required.');
		case 'not_found':
			return notFound();
		case 'conflict':
			return ninjaError(409, 'conflict', 'This request cannot change in its current state.');
		case 'throttled': {
			const refusal = throttled();
			refusal.headers.set('Retry-After', '1800');
			return refusal;
		}
		case 'validation':
			return validationError([
				{
					field: 'body.clubs',
					code: 'unknown_club',
					message: "We couldn't find a club with one of these codes."
				}
			]);
	}
}

/** A two-factor step older than a few minutes: 403 `reauthentication_required`. */
function stepUpRefusal(store: MockStore, email: string): Response {
	return ninjaError(
		403,
		'reauthentication_required',
		enrolledIn(store, email) ? STEP_UP : STEP_UP_NO_MFA
	);
}

/** The backend's `has_mfa`: an authenticator app or a passkey (ADR 0056). */
function enrolledIn(store: MockStore, email: string): boolean {
	const account = store.accountByEmail(email);
	return account ? hasMfa(account) : false;
}

/**
 * The OPEN API. Every operation uses `account_auth`: no session is a 401 (before
 * anything else), then an unsafe method needs a valid CSRF token (403), as in
 * `config/auth.py`. The body schema comes next (422), then the view.
 *
 * `GET /api/v1/players/{code}` would also match `/api/v1/players/search`, so `createHandlers`
 * puts the search handlers first.
 */
export function createOpenHandlers(store: MockStore) {
	/** An Event operation's refusal as the backend sends it, or the Event with `status`. */
	function eventAnswer(
		result: EventResult,
		status: 200 | 201 | 204,
		response: { untyped(r: Response): Response }
	): Response {
		if (result.ok) {
			return response.untyped(HttpResponse.json(store.eventOut(result.event), { status }));
		}
		switch (result.kind) {
			case 'forbidden':
				return response.untyped(ninjaError(403, 'forbidden', EVENT_FORBIDDEN));
			case 'not_found':
				return response.untyped(notFound());
			case 'conflict':
				return response.untyped(
					ninjaError(409, 'conflict', status === 204 ? EVENT_PROTECTED : EVENT_LOCKED)
				);
			case 'validation':
				return response.untyped(validationError(result.issues));
		}
	}

	/** The refusal of an organizer's change of an Event's match, as the backend sends it. */
	function changeRefusal(
		result: Extract<OrganizerChangeResult, { ok: false }>,
		email: string
	): Response {
		switch (result.kind) {
			case 'reauthenticate':
				return stepUpRefusal(store, email);
			case 'not_found':
				return notFound();
			case 'organizer_trial':
				return ninjaError(409, 'organizer_trial', ORGANIZER_TRIAL);
			case 'change_window_closed':
				return ninjaError(409, 'change_window_closed', CHANGE_WINDOW_CLOSED);
			case 'conflict':
				return stateConflict();
			case 'duplicate':
				return duplicateMatch(result.existing);
			case 'validation':
				return validationError(result.issues);
		}
	}

	/** An answer to a link request as the backend sends it. */
	function linkRefusal(answer: Extract<LinkAnswer, { ok: false }>): Response {
		return answer.kind === 'not_found'
			? notFound()
			: ninjaError(403, 'link_not_allowed', answer.message);
	}

	function guard(request: Request, cookies: Record<string, string | undefined>): Response | string {
		const account = store.currentAccount();
		if (!account) return unauthorized();
		if (!csrfValid(request, cookies, store)) return csrfFailed();
		return account.email;
	}

	/** Whom a player read answers as (`view_as`), or the 422. */
	function readViewer(request: Request, email: string, code: string): Response | string {
		const viewAs = new URL(request.url).searchParams.get('view_as');
		const viewer = store.readViewer(email, code, viewAs);
		return viewer.ok ? viewer.email : validationError(viewer.issues);
	}

	function change(action: 'confirm' | 'dispute') {
		const path = `/api/v1/matches/{code}/${action}` as const;
		const handler = ({
			request,
			cookies,
			params,
			response
		}: Parameters<Parameters<typeof http.post<typeof path>>[1]>[0]) => {
			const email = guard(request, cookies);
			if (typeof email !== 'string') return response.untyped(email);
			const code = normalizeCode(params.code, 'match');
			if (!code.ok) return response.untyped(notFound());
			const result = store.changeMatch(email, code.value, action);
			if (!result.ok) {
				return response.untyped(result.kind === 'conflict' ? stateConflict() : notFound());
			}
			return response(200).json(store.matchOut(result.match, email));
		};
		return http.post(path, handler);
	}

	return [
		// `config/auth.py`: an account that must have two-factor and has none, or has it and this
		// session did not pass it, gets 403 `mfa_required` on every operation, after the CSRF check
		// of an unsafe request. Any other request falls through to its own handler.
		anyHttp.all('*/api/v1/*', ({ request, cookies }) => {
			if (!store.mfaRequiredNow()) return undefined;
			if (!csrfValid(request, cookies, store)) return csrfFailed();
			return ninjaError(403, 'mfa_required', 'Two-factor authentication is required.');
		}),

		// `config/auth.py` (ADR 0082): then an account that has not accepted the current version of
		// each agreement gets 403 `agreements_required`, after the CSRF check, on every operation
		// but the six `account_auth_unheld` protects. Any other request falls through.
		anyHttp.all('*/api/v1/*', ({ request, cookies }) => {
			if (!store.agreementsPendingNow() || isUnheld(request)) return undefined;
			if (!csrfValid(request, cookies, store)) return csrfFailed();
			return agreementsRequired();
		}),

		// `get_link_request`: another account's, an ended, a used and an unknown one are one 404.
		http.get('/api/v1/me/link-requests/{handle}', ({ request, cookies, params, response }) => {
			const email = guard(request, cookies);
			if (typeof email !== 'string') return response.untyped(email);
			const link = store.linkRequest(params.handle, email);
			return link ? response(200).json(link) : response.untyped(notFound());
		}),

		// `approve_link_request` and `deny_link_request`: each works once.
		http.post(
			'/api/v1/me/link-requests/{handle}/approve',
			({ request, cookies, params, response }) => {
				const email = guard(request, cookies);
				if (typeof email !== 'string') return response.untyped(email);
				const answer = store.approveLink(params.handle, email);
				if (!answer.ok) return response.untyped(linkRefusal(answer));
				return response(200).json({ redirect_to: answer.redirectTo });
			}
		),
		http.post(
			'/api/v1/me/link-requests/{handle}/deny',
			({ request, cookies, params, response }) => {
				const email = guard(request, cookies);
				if (typeof email !== 'string') return response.untyped(email);
				const answer = store.denyLink(params.handle, email);
				if (!answer.ok) return response.untyped(linkRefusal(answer));
				return response(200).json({ redirect_to: answer.redirectTo });
			}
		),

		// `list_linked_apps`: a plain list, oldest first.
		http.get('/api/v1/me/linked-apps', ({ request, cookies, response }) => {
			const email = guard(request, cookies);
			if (typeof email !== 'string') return response.untyped(email);
			return response(200).json(store.linkedApps(email));
		}),

		// `revoke_linked_app`: another account's, a removed and an unknown one are one 404.
		http.delete('/api/v1/me/linked-apps/{client_id}', ({ request, cookies, params, response }) => {
			const email = guard(request, cookies);
			if (typeof email !== 'string') return response.untyped(email);
			if (!store.removeLinkedApp(params.client_id, email)) return response.untyped(notFound());
			return response(204).empty();
		}),

		// `get_agreements`: works while held.
		http.get('/api/v1/accounts/me/agreements', ({ request, cookies, response }) => {
			const email = guard(request, cookies);
			if (typeof email !== 'string') return response.untyped(email);
			return response(200).json({ agreements: store.agreementStatuses(email) });
		}),

		// `accept_agreements`: works while held. A 422 per refused field, and nothing recorded.
		http.post('/api/v1/accounts/me/agreements', async ({ request, cookies, response }) => {
			const email = guard(request, cookies);
			if (typeof email !== 'string') return response.untyped(email);
			const result = store.acceptAgreements(email, readObject(await readJson(request)));
			if (!result.ok) return response.untyped(validationError(result.issues));
			return response(200).json({ agreements: result.agreements });
		}),

		// `list_my_organizers`: the signed-in account's own memberships.
		http.get('/api/v1/organizer/organizers', ({ request, cookies, response }) => {
			const email = guard(request, cookies);
			if (typeof email !== 'string') return response.untyped(email);
			return response(200).json(structuredClone(store.accountByEmail(email)?.organizers ?? []));
		}),

		// `create_organizer`: the schema (422), then a verified login address (403), then the limit
		// per account (409). No two-factor needed. 201 with the account's new admin membership.
		http.post('/api/v1/organizer/organizers', async ({ request, cookies, response }) => {
			const email = guard(request, cookies);
			if (typeof email !== 'string') return response.untyped(email);
			const body = await readJson(request);
			const shape = organizerCreateIssues(body);
			if (shape.length > 0) return response.untyped(validationError(shape));
			const result = store.createOrganizer(email, (body as OrganizerCreateIn).name);
			if (!result.ok) {
				return response.untyped(
					result.kind === 'unverified'
						? ninjaError(403, 'forbidden', ORGANIZER_ADDRESS_NOT_VERIFIED)
						: ninjaError(409, 'conflict', ORGANIZER_CREATE_LIMIT_REACHED)
				);
			}
			return response(201).json(result.membership);
		}),

		// `get_club`: any signed-in account reads a club's public profile.
		http.get('/api/v1/clubs/{code}', ({ request, cookies, params, response }) => {
			const email = guard(request, cookies);
			if (typeof email !== 'string') return response.untyped(email);
			const club = store.club(params.code);
			if (!club) return response.untyped(notFound());
			return response(200).json(club);
		}),

		// `get_organizer_verification_request`: an admin member with two-factor. 404 when none is open.
		http.get(
			'/api/v1/organizer/organizers/{code}/verification-request',
			({ request, cookies, params, response }) => {
				const email = guard(request, cookies);
				if (typeof email !== 'string') return response.untyped(email);
				const admin = store.verificationAdmin(email, params.code);
				if (!admin.ok) return response.untyped(verificationRefusal(admin.kind));
				const open = store.verificationRequestOf(admin.value.organizer);
				if (!open) return response.untyped(notFound());
				return response(200).json(store.verificationChecksOut(admin.value.organizer, open));
			}
		),

		// `request_organizer_verification`: two-factor, a recent two-factor step, the form (422), then
		// 409 when the organizer is verified or already has an open request.
		http.post(
			'/api/v1/organizer/organizers/{code}/verification-request',
			async ({ request, cookies, params, response }) => {
				const email = guard(request, cookies);
				if (typeof email !== 'string') return response.untyped(email);
				const admin = store.verificationAdmin(email, params.code);
				if (!admin.ok) return response.untyped(verificationRefusal(admin.kind));
				if (!store.steppedUp()) return response.untyped(stepUpRefusal(store, email));
				const body = await readJson(request);
				const shape = verificationRequestIssues(body);
				if (shape.length > 0) return response.untyped(validationError(shape));
				const result = store.createVerificationRequest(
					email,
					params.code,
					body as OrganizerVerificationRequestIn
				);
				if (!result.ok) return response.untyped(verificationRefusal(result.kind));
				return response(201).json(result.value);
			}
		),

		// `update_organizer_verification_request`: the same guards, then 409 unless a question is open.
		http.patch(
			'/api/v1/organizer/organizers/{code}/verification-request',
			async ({ request, cookies, params, response }) => {
				const email = guard(request, cookies);
				if (typeof email !== 'string') return response.untyped(email);
				const admin = store.verificationAdmin(email, params.code);
				if (!admin.ok) return response.untyped(verificationRefusal(admin.kind));
				if (!store.steppedUp()) return response.untyped(stepUpRefusal(store, email));
				const body = await readJson(request);
				const shape = verificationRequestIssues(body);
				if (shape.length > 0) return response.untyped(validationError(shape));
				const result = store.answerVerificationQuestion(
					email,
					params.code,
					body as OrganizerVerificationRequestIn
				);
				if (!result.ok) return response.untyped(verificationRefusal(result.kind));
				const open = store.verificationRequestOf(result.value.organizer);
				if (!open) return response.untyped(notFound());
				return response(200).json(store.verificationChecksOut(result.value.organizer, open));
			}
		),

		// `check_organizer_verification_request`: runs the checks in the background (a read soon
		// after shows them). Limited per organizer, with Retry-After.
		http.post(
			'/api/v1/organizer/organizers/{code}/verification-request/checks',
			({ request, cookies, params, response }) => {
				const email = guard(request, cookies);
				if (typeof email !== 'string') return response.untyped(email);
				const result = store.runVerificationChecks(email, params.code);
				if (!result.ok) return response.untyped(verificationRefusal(result.kind));
				const open = store.verificationRequestOf(result.value.organizer);
				if (!open) return response.untyped(notFound());
				return response(202).json(store.verificationChecksOut(result.value.organizer, open));
			}
		),

		// `list_organizer_partner_applications`: two-factor, then any member. A plain list.
		http.get(
			'/api/v1/organizer/organizers/{code}/partner-applications',
			({ request, cookies, params, response }) => {
				const email = guard(request, cookies);
				if (typeof email !== 'string') return response.untyped(email);
				if (!enrolledIn(store, email)) {
					return response.untyped(verificationRefusal('mfa_required'));
				}
				const rows = store.organizerPlatforms(email, params.code);
				return rows ? response(200).json(rows) : response.untyped(notFound());
			}
		),

		// `grant_organizer_application`: the body (422), two-factor, a recent two-factor step, who may
		// (404), then the application: 409 when owned or granted, one 422 for any that can't be.
		http.post(
			'/api/v1/organizer/organizers/{code}/application-grants',
			async ({ request, cookies, params, response }) => {
				const email = guard(request, cookies);
				if (typeof email !== 'string') return response.untyped(email);
				const body = await readJson(request);
				const shape = applicationGrantIssues(body);
				if (shape.length > 0) return response.untyped(validationError(shape));
				if (!enrolledIn(store, email)) {
					return response.untyped(verificationRefusal('mfa_required'));
				}
				if (!store.steppedUp()) return response.untyped(stepUpRefusal(store, email));
				const { application } = body as ApplicationGrantIn;
				const result = store.grantPlatform(email, params.code, application);
				if (result.ok) return response(201).json(result.row);
				switch (result.kind) {
					case 'not_found':
						return response.untyped(notFound());
					case 'already_granted':
						return response.untyped(ninjaError(409, 'already_granted', ALREADY_GRANTED));
					case 'unknown':
						return response.untyped(
							validationError([
								{
									field: 'body.application',
									code: 'invalid',
									message: UNKNOWN_APPLICATION_MESSAGE
								}
							])
						);
				}
			}
		),

		// `remove_organizer_application_grant`: the same guards. An owned application has no grant.
		http.delete(
			'/api/v1/organizer/organizers/{code}/application-grants/{application}',
			({ request, cookies, params, response }) => {
				const email = guard(request, cookies);
				if (typeof email !== 'string') return response.untyped(email);
				if (!enrolledIn(store, email)) {
					return response.untyped(verificationRefusal('mfa_required'));
				}
				if (!store.steppedUp()) return response.untyped(stepUpRefusal(store, email));
				if (!store.removePlatform(email, params.code, params.application)) {
					return response.untyped(notFound());
				}
				return response(204).empty();
			}
		),

		// An organizer's name and members (backend ADR 0054 and 0057). `update_organizer`: the body
		// (422), two-factor, who may (404), then a verified organizer keeps its name (409).
		http.patch(
			'/api/v1/organizer/organizers/{code}',
			async ({ request, cookies, params, response }) => {
				const email = guard(request, cookies);
				if (typeof email !== 'string') return response.untyped(email);
				const body = await readJson(request);
				const shape = organizerCreateIssues(body);
				if (shape.length > 0) return response.untyped(validationError(shape));
				if (!enrolledIn(store, email)) {
					return response.untyped(verificationRefusal('mfa_required'));
				}
				const { name } = body as OrganizerUpdateIn;
				const result = store.renameOrganizer(email, params.code, name);
				if (!result.ok) return response.untyped(memberRefusal(result.kind));
				return response(200).json(result.membership);
			}
		),

		http.get(
			'/api/v1/organizer/organizers/{code}/members',
			({ request, cookies, params, response }) => {
				const email = guard(request, cookies);
				if (typeof email !== 'string') return response.untyped(email);
				if (!enrolledIn(store, email)) {
					return response.untyped(verificationRefusal('mfa_required'));
				}
				const rows = store.organizerMembers(email, params.code);
				return rows ? response(200).json(rows) : response.untyped(notFound());
			}
		),

		// `invite_organizer_member`: the limit of a day counts every request and comes first. The
		// same 202 for every address.
		http.post(
			'/api/v1/organizer/organizers/{code}/invites',
			async ({ request, cookies, params, response }) => {
				const email = guard(request, cookies);
				if (typeof email !== 'string') return response.untyped(email);
				if (store.organizerInviteThrottled(email)) return response.untyped(throttledForADay());
				const body = await readJson(request);
				const shape = organizerInviteIssues(body);
				if (shape.length > 0) return response.untyped(validationError(shape));
				if (!enrolledIn(store, email)) {
					return response.untyped(verificationRefusal('mfa_required'));
				}
				if (!store.steppedUp()) return response.untyped(stepUpRefusal(store, email));
				const invite = body as OrganizerInviteIn;
				const result = store.inviteMember(email, params.code, invite.email, invite.role);
				if (!result.ok) return response.untyped(memberRefusal(result.kind));
				return response(202).json({ message: INVITE_SENT });
			}
		),

		http.patch(
			'/api/v1/organizer/organizers/{code}/members/{player}',
			async ({ request, cookies, params, response }) => {
				const email = guard(request, cookies);
				if (typeof email !== 'string') return response.untyped(email);
				const body = await readJson(request);
				const shape = organizerMemberRoleIssues(body);
				if (shape.length > 0) return response.untyped(validationError(shape));
				if (!enrolledIn(store, email)) {
					return response.untyped(verificationRefusal('mfa_required'));
				}
				if (!store.steppedUp()) return response.untyped(stepUpRefusal(store, email));
				const { role } = body as OrganizerMemberRoleIn;
				const result = store.changeMemberRole(email, params.code, params.player, role);
				if (!result.ok) return response.untyped(memberRefusal(result.kind));
				return response(200).json(result.row);
			}
		),

		http.delete(
			'/api/v1/organizer/organizers/{code}/members/{player}',
			({ request, cookies, params, response }) => {
				const email = guard(request, cookies);
				if (typeof email !== 'string') return response.untyped(email);
				if (!enrolledIn(store, email)) {
					return response.untyped(verificationRefusal('mfa_required'));
				}
				if (!store.steppedUp()) return response.untyped(stepUpRefusal(store, email));
				const result = store.removeMember(email, params.code, params.player);
				if (!result.ok) return response.untyped(memberRefusal(result.kind));
				return response(204).empty();
			}
		),

		// `accept_organizer_invite`: no two-factor needed. One 404 for every cause.
		http.post('/api/v1/organizer/invites/accept', async ({ request, cookies, response }) => {
			const email = guard(request, cookies);
			if (typeof email !== 'string') return response.untyped(email);
			const body = await readJson(request);
			const shape = organizerInviteAcceptIssues(body);
			if (shape.length > 0) return response.untyped(validationError(shape));
			const { key } = body as OrganizerInviteAcceptIn;
			const result = store.acceptInvite(email, key);
			if (!result.ok) return response.untyped(memberRefusal(result.kind));
			return response(200).json(result.membership);
		}),

		// `list_organizer_events`: every Event of every organizer the account is a member of,
		// either role, verified or not.
		http.get('/api/v1/organizer/events', ({ request, cookies, response }) => {
			const email = guard(request, cookies);
			if (typeof email !== 'string') return response.untyped(email);
			const url = new URL(request.url);
			const page = pageQuery(url.searchParams.get('limit'), url.searchParams.get('offset'));
			if (!page.ok) return response.untyped(validationError(page.issues));
			const all = store.organizerEvents(email);
			const { limit, offset } = page.value;
			return response(200).json({
				items: all.slice(offset, offset + limit).map((e) => store.eventOut(e)),
				count: all.length
			});
		}),

		// `create_organizer_event`: a verified organizer the account is a member of, and two-factor
		// on the account. Anything else is the same plain 403, before the club is read.
		http.post('/api/v1/organizer/events', async ({ request, cookies, response }) => {
			const email = guard(request, cookies);
			if (typeof email !== 'string') return response.untyped(email);
			const body = await readJson(request);
			const shape = eventCreateIssues(body);
			if (shape.length > 0) return response.untyped(validationError(shape));
			const result = store.createEvent(email, body as EventCreateIn);
			return eventAnswer(result, 201, response);
		}),

		// `update_organizer_event`: anyone who may not manage the Event gets the same 404.
		http.patch(
			'/api/v1/organizer/events/{code}',
			async ({ request, cookies, params, response }) => {
				const email = guard(request, cookies);
				if (typeof email !== 'string') return response.untyped(email);
				const body = await readJson(request);
				const shape = eventUpdateIssues(body);
				if (shape.length > 0) return response.untyped(validationError(shape));
				const result = store.updateEvent(email, params.code, body as EventUpdateIn);
				return eventAnswer(result, 200, response);
			}
		),

		http.delete('/api/v1/organizer/events/{code}', ({ request, cookies, params, response }) => {
			const email = guard(request, cookies);
			if (typeof email !== 'string') return response.untyped(email);
			const result = store.deleteEvent(email, params.code);
			if (!result.ok) return eventAnswer(result, 204, response);
			return response(204).empty();
		}),

		// `list_organizer_club_grants`: an account without two-factor gets `mfa_required` before
		// any lookup, then anyone but an admin member gets 404.
		http.get(
			'/api/v1/organizer/organizers/{code}/club-grants',
			({ request, cookies, params, response }) => {
				const email = guard(request, cookies);
				if (typeof email !== 'string') return response.untyped(email);
				if (!enrolledIn(store, email)) {
					return response.untyped(
						ninjaError(403, 'mfa_required', 'Two-factor authentication is required.')
					);
				}
				const grants = store.clubGrants(email, params.code);
				if (!grants) return response.untyped(notFound());
				return response(200).json(grants);
			}
		),

		// `create_results_file`: the form's schema (422), then a recent two-factor step (403, before
		// the Event lookup), then who may manage the Event (404), then the size (413). 202 with the
		// file pending.
		http.post(
			'/api/v1/organizer/events/{code}/results-files',
			async ({ request, cookies, params, response }) => {
				const email = guard(request, cookies);
				if (typeof email !== 'string') return response.untyped(email);
				const form = await request.formData().catch(() => new FormData());
				const shape = resultsUploadIssues(form);
				if (!shape.ok) return response.untyped(validationError(shape.issues));
				const { file, gameTarget, location } = shape.value;
				const result = store.createResultsFile(email, params.code, {
					bytes: new Uint8Array(await file.arrayBuffer()),
					gameTarget,
					location
				});
				if (!result.ok) {
					switch (result.kind) {
						case 'reauthenticate': {
							return response.untyped(stepUpRefusal(store, email));
						}
						case 'not_found':
							return response.untyped(notFound());
						case 'too_large':
							return response.untyped(ninjaError(413, 'too_large', FILE_TOO_LARGE));
					}
				}
				return response(202).json(store.resultsFileOut(result.file, 'accepted'));
			}
		),

		// `get_results_file`: the uploader only. Anyone else gets the same 404 as an unknown code.
		http.get('/api/v1/organizer/results-files/{code}', ({ request, cookies, params, response }) => {
			const email = guard(request, cookies);
			if (typeof email !== 'string') return response.untyped(email);
			const file = store.readResultsFile(email, params.code);
			if (!file) return response.untyped(notFound());
			return response(200).json(file);
		}),

		// An Event's matches, for its organizer (backend ADR 0126 and 0130). Each change checks the
		// body, then the two-factor step before any lookup, as `apps/matches/api.py` does.
		http.get(
			'/api/v1/organizer/events/{code}/matches',
			({ request, cookies, params, response }) => {
				const email = guard(request, cookies);
				if (typeof email !== 'string') return response.untyped(email);
				const url = new URL(request.url);
				const page = pageQuery(url.searchParams.get('limit'), url.searchParams.get('offset'));
				if (!page.ok) return response.untyped(validationError(page.issues));
				const found = store.listEventMatches(
					email,
					params.code,
					page.value.limit,
					page.value.offset
				);
				if (!found) return response.untyped(notFound());
				return response(200).json({
					items: found.items.map((match) => store.eventMatchOut(match, email)),
					count: found.count
				});
			}
		),

		http.post(
			'/api/v1/organizer/events/{code}/matches',
			async ({ request, cookies, params, response }) => {
				const email = guard(request, cookies);
				if (typeof email !== 'string') return response.untyped(email);
				const body = await readJson(request);
				const shape = matchCreateIssues(body);
				if (shape.length > 0) return response.untyped(validationError(shape));
				const result = store.addEventMatch(email, params.code, body as MatchCreateIn);
				if (!result.ok) return response.untyped(changeRefusal(result, email));
				return response(result.created ? 201 : 200).json(store.matchOut(result.match, email));
			}
		),

		http.post(
			'/api/v1/organizer/matches/{code}/correction',
			async ({ request, cookies, params, response }) => {
				const email = guard(request, cookies);
				if (typeof email !== 'string') return response.untyped(email);
				const body = await readJson(request);
				const shape = eventCorrectionIssues(body);
				if (shape.length > 0) return response.untyped(validationError(shape));
				const code = normalizeCode(params.code, 'match');
				const result = store.correctEventMatch(
					email,
					code.ok ? code.value : null,
					body as DisputeCorrectionIn
				);
				if (!result.ok) return response.untyped(changeRefusal(result, email));
				return response(200).json(store.matchOut(result.match, email));
			}
		),

		http.post(
			'/api/v1/organizer/matches/{code}/void',
			async ({ request, cookies, params, response }) => {
				const email = guard(request, cookies);
				if (typeof email !== 'string') return response.untyped(email);
				const shape = organizerReasonIssues(await readJson(request));
				if (shape.length > 0) return response.untyped(validationError(shape));
				const code = normalizeCode(params.code, 'match');
				const result = store.voidEventMatch(email, code.ok ? code.value : null);
				if (!result.ok) return response.untyped(changeRefusal(result, email));
				return response(200).json(store.matchOut(result.match, email));
			}
		),

		// `report_organizer`, after the `mfa_required` catch-all above and `guard`. The throttle
		// counts every request of the account and comes first, then the body (422), then an
		// organizer that is not verified or an account with no player (404), then an open report
		// by this account on that organizer (409).
		http.post(
			'/api/v1/organizers/{code}/reports',
			async ({ request, cookies, params, response }) => {
				const email = guard(request, cookies);
				if (typeof email !== 'string') return response.untyped(email);
				if (store.organizerReportThrottled(email)) {
					const refusal = throttled();
					refusal.headers.set('Retry-After', '86400');
					return response.untyped(refusal);
				}
				const body = await readJson(request);
				const shape = organizerReportIssues(body);
				if (shape.length > 0) return response.untyped(validationError(shape));
				const { reason } = body as OrganizerReportIn;
				const result = store.reportOrganizer(email, params.code, reason);
				if (!result.ok) {
					return response.untyped(
						result.kind === 'conflict'
							? ninjaError(409, 'conflict', 'You already have an open report on this organizer.')
							: notFound()
					);
				}
				const { organizer, createdAt } = result.report;
				return response(201).json({ organizer, reason, created_at: createdAt });
			}
		),

		http.get('/api/v1/accounts/me', ({ request, cookies, response }) => {
			const email = guard(request, cookies);
			if (typeof email !== 'string') return response.untyped(email);
			return response(200).json({ email });
		}),

		// `delete_current_account`, after the `mfa_required` catch-all above and `guard`. The
		// throttle counts every attempt of the session and comes first, so repeated tries end in
		// 429 even when each was refused. Then a recent reauthentication, then staff (409).
		http.delete('/api/v1/accounts/me', ({ request, cookies, response }) => {
			const email = guard(request, cookies);
			if (typeof email !== 'string') return response.untyped(email);
			if (store.deleteAttemptThrottled()) return response.untyped(throttled());
			if (!store.recentlyReauthenticated()) {
				return response.untyped(reauthenticationRequiredOpen());
			}
			if (store.accountByEmail(email)?.staff) {
				return response.untyped(
					ninjaError(409, 'conflict', 'A staff account cannot be deleted here.')
				);
			}
			store.deleteAccount(email);
			return response(204).empty();
		}),

		// `request_data_export`, after the `mfa_required` catch-all above and `guard`. A recent
		// reauthentication comes first, then the account's few requests a day (429 with
		// Retry-After). The export is built at once and its link is in the outbox.
		http.post('/api/v1/me/export', ({ request, cookies, response }) => {
			const email = guard(request, cookies);
			if (typeof email !== 'string') return response.untyped(email);
			if (!store.recentlyReauthenticated()) {
				return response.untyped(reauthenticationRequiredOpen());
			}
			if (store.dataExportThrottled(email)) {
				const refusal = throttled();
				refusal.headers.set('Retry-After', '86400');
				return response.untyped(refusal);
			}
			return response(202).json({ requested_at: store.requestDataExport(email) });
		}),

		// `download_data_export`: no reauthentication. The account's own key works once; any
		// other key, used, unknown or another account's, gets the same 404.
		http.post('/api/v1/me/export/download', async ({ request, cookies, response }) => {
			const email = guard(request, cookies);
			if (typeof email !== 'string') return response.untyped(email);
			const key = readObject(await readJson(request)).key;
			if (typeof key !== 'string') {
				return response.untyped(
					validationError([{ field: 'body.key', code: 'missing', message: 'Field required' }])
				);
			}
			const data = store.takeDataExport(email, key);
			if (!data) return response.untyped(notFound());
			return response.untyped(
				HttpResponse.json(data, {
					status: 200,
					headers: { 'Content-Disposition': 'attachment; filename="open-data-export.json"' }
				})
			);
		}),

		// `list_my_notifications` (ADR 0075): newest first, with the unread count.
		http.get('/api/v1/me/notifications', ({ request, cookies, response }) => {
			const email = guard(request, cookies);
			if (typeof email !== 'string') return response.untyped(email);
			const url = new URL(request.url);
			const page = pageQuery(url.searchParams.get('limit'), url.searchParams.get('offset'));
			if (!page.ok) return response.untyped(validationError(page.issues));
			return response(200).json(
				store.listNotifications(email, page.value.limit, page.value.offset)
			);
		}),

		// `mark_all_notifications_read`: how many it marked.
		http.post('/api/v1/me/notifications/read-all', ({ request, cookies, response }) => {
			const email = guard(request, cookies);
			if (typeof email !== 'string') return response.untyped(email);
			return response(200).json({ marked: store.markAllNotificationsRead(email) });
		}),

		// `mark_notification_read`: an unknown handle and another account's get the same 404.
		http.post(
			'/api/v1/me/notifications/{handle}/read',
			({ request, cookies, params, response }) => {
				const email = guard(request, cookies);
				if (typeof email !== 'string') return response.untyped(email);
				if (!store.markNotificationRead(email, params.handle)) {
					return response.untyped(notFound());
				}
				return response(204).empty();
			}
		),

		// `get_push_config` (ADR 0075): push is on, with a made-up key. The mocks send no push.
		http.get('/api/v1/push/config', ({ request, cookies, response }) => {
			const email = guard(request, cookies);
			if (typeof email !== 'string') return response.untyped(email);
			return response(200).json({ enabled: true, public_key: MOCK_VAPID_PUBLIC_KEY });
		}),

		// `register_push_subscription` and `remove_push_subscription`: accepted and kept nowhere.
		http.post('/api/v1/me/push-subscriptions', ({ request, cookies, response }) => {
			const email = guard(request, cookies);
			if (typeof email !== 'string') return response.untyped(email);
			return response(204).empty();
		}),
		http.delete('/api/v1/me/push-subscriptions', ({ request, cookies, response }) => {
			const email = guard(request, cookies);
			if (typeof email !== 'string') return response.untyped(email);
			return response(204).empty();
		}),

		http.post('/api/v1/matches/', async ({ request, cookies, response }) => {
			const email = guard(request, cookies);
			if (typeof email !== 'string') return response.untyped(email);
			const body = await readJson(request);
			const shape = matchCreateIssues(body);
			if (shape.length > 0) return response.untyped(validationError(shape));
			const result = store.submitMatch(email, body as components['schemas']['MatchCreateIn']);
			if (!result.ok) {
				if (result.kind === 'forbidden') return response.untyped(cannotSubmit());
				if (result.kind === 'duplicate') return response.untyped(duplicateMatch(result.existing));
				return response.untyped(validationError(result.issues));
			}
			return response(201).json(store.matchOut(result.match, email));
		}),

		// Only the match's players can read it. Anyone else, and any unknown or malformed code,
		// gets the same 404.
		http.get('/api/v1/matches/{code}', ({ request, cookies, params, response }) => {
			const email = guard(request, cookies);
			if (typeof email !== 'string') return response.untyped(email);
			const code = normalizeCode(params.code, 'match');
			if (!code.ok) return response.untyped(notFound());
			const match = store.matchForParticipant(email, code.value);
			if (!match) return response.untyped(notFound());
			return response(200).json(store.myMatchOut(match, email));
		}),

		change('confirm'),
		change('dispute'),

		http.post(
			'/api/v1/matches/{code}/withdraw-dispute',
			({ request, cookies, params, response }) => {
				const email = guard(request, cookies);
				if (typeof email !== 'string') return response.untyped(email);
				const code = normalizeCode(params.code, 'match');
				if (!code.ok) return response.untyped(notFound());
				const result = store.withdrawDispute(email, code.value);
				if (!result.ok) {
					return response.untyped(result.kind === 'conflict' ? stateConflict() : notFound());
				}
				return response(200).json(store.matchOut(result.match, email));
			}
		),

		http.post(
			'/api/v1/matches/{code}/correction',
			async ({ request, cookies, params, response }) => {
				const email = guard(request, cookies);
				if (typeof email !== 'string') return response.untyped(email);
				const code = normalizeCode(params.code, 'match');
				if (!code.ok) return response.untyped(notFound());
				const body = await readJson(request);
				const shape = matchCreateIssues(body);
				if (shape.length > 0) return response.untyped(validationError(shape));
				const result = store.correctMatch(
					email,
					code.value,
					body as components['schemas']['MatchCorrectionIn']
				);
				if (!result.ok) {
					if (result.kind === 'not_found') return response.untyped(notFound());
					if (result.kind === 'conflict') return response.untyped(stateConflict());
					if (result.kind === 'duplicate') return response.untyped(duplicateMatch(result.existing));
					return response.untyped(validationError(result.issues));
				}
				return response(200).json(store.matchOut(result.match, email));
			}
		),

		// `resolve_match_dispute`: a member of the Event's verified organizer, with two-factor, who
		// did not play, settles the dispute. Anyone else gets the unknown-code 404.
		http.post(
			'/api/v1/matches/{code}/resolve-dispute',
			async ({ request, cookies, params, response }) => {
				const email = guard(request, cookies);
				if (typeof email !== 'string') return response.untyped(email);
				const body = await readJson(request);
				const shape = disputeResolutionIssues(body);
				if (shape.length > 0) return response.untyped(validationError(shape));
				const code = normalizeCode(params.code, 'match');
				if (!code.ok) return response.untyped(notFound());
				const { outcome } = body as DisputeResolutionIn;
				const result = store.resolveDispute(email, code.value, outcome);
				if (!result.ok) {
					return response.untyped(result.kind === 'conflict' ? stateConflict() : notFound());
				}
				return response(200).json(store.matchOut(result.match, email));
			}
		),

		// `correct_disputed_match`: as `resolve_match_dispute`, and every Club the match names must
		// have consented to the organizer. The disputed match is voided, the correction confirmed.
		http.post(
			'/api/v1/matches/{code}/dispute-correction',
			async ({ request, cookies, params, response }) => {
				const email = guard(request, cookies);
				if (typeof email !== 'string') return response.untyped(email);
				const body = await readJson(request);
				const shape = disputeCorrectionIssues(body);
				if (shape.length > 0) return response.untyped(validationError(shape));
				const code = normalizeCode(params.code, 'match');
				if (!code.ok) return response.untyped(notFound());
				const result = store.correctDisputedMatch(email, code.value, body as DisputeCorrectionIn);
				if (!result.ok) {
					if (result.kind === 'not_found') return response.untyped(notFound());
					if (result.kind === 'conflict') return response.untyped(stateConflict());
					if (result.kind === 'duplicate') return response.untyped(duplicateMatch(result.existing));
					return response.untyped(validationError(result.issues));
				}
				return response(200).json(store.matchOut(result.match, email));
			}
		),

		// `dispute_match_void` and `withdraw_void_dispute`: a player disputes the organizer's void of
		// their match once, and may withdraw. The match stays voided (backend ADR 0131).
		http.post('/api/v1/matches/{code}/void-dispute', ({ request, cookies, params, response }) => {
			const email = guard(request, cookies);
			if (typeof email !== 'string') return response.untyped(email);
			const code = normalizeCode(params.code, 'match');
			if (!code.ok) return response.untyped(notFound());
			const result = store.disputeVoid(email, code.value);
			if (!result.ok) {
				return response.untyped(result.kind === 'conflict' ? stateConflict() : notFound());
			}
			return response(200).json(store.matchOut(result.match, email));
		}),
		http.post(
			'/api/v1/matches/{code}/void-dispute/withdraw',
			({ request, cookies, params, response }) => {
				const email = guard(request, cookies);
				if (typeof email !== 'string') return response.untyped(email);
				const code = normalizeCode(params.code, 'match');
				if (!code.ok) return response.untyped(notFound());
				const result = store.withdrawVoidDispute(email, code.value);
				if (!result.ok) {
					return response.untyped(result.kind === 'conflict' ? stateConflict() : notFound());
				}
				return response(200).json(store.matchOut(result.match, email));
			}
		),

		// `resolve_void_dispute` and `correct_disputed_void`: a member settles the dispute of the void.
		// A restore and a correction answer with the new match.
		http.post(
			'/api/v1/matches/{code}/void-dispute/resolve',
			async ({ request, cookies, params, response }) => {
				const email = guard(request, cookies);
				if (typeof email !== 'string') return response.untyped(email);
				const body = await readJson(request);
				const shape = voidResolutionIssues(body);
				if (shape.length > 0) return response.untyped(validationError(shape));
				const code = normalizeCode(params.code, 'match');
				if (!code.ok) return response.untyped(notFound());
				const { outcome } = body as VoidDisputeResolutionIn;
				const result = store.resolveVoidDispute(email, code.value, outcome);
				if (!result.ok) return response.untyped(changeRefusal(result, email));
				return response(200).json(store.matchOut(result.match, email));
			}
		),
		http.post(
			'/api/v1/matches/{code}/void-dispute/correction',
			async ({ request, cookies, params, response }) => {
				const email = guard(request, cookies);
				if (typeof email !== 'string') return response.untyped(email);
				const body = await readJson(request);
				const shape = eventCorrectionIssues(body);
				if (shape.length > 0) return response.untyped(validationError(shape));
				const code = normalizeCode(params.code, 'match');
				if (!code.ok) return response.untyped(notFound());
				const result = store.correctDisputedVoid(email, code.value, body as DisputeCorrectionIn);
				if (!result.ok) return response.untyped(changeRefusal(result, email));
				return response(200).json(store.matchOut(result.match, email));
			}
		),

		http.post('/api/v1/matches/{code}/vouch', ({ request, cookies, params, response }) => {
			const email = guard(request, cookies);
			if (typeof email !== 'string') return response.untyped(email);
			const code = normalizeCode(params.code, 'match');
			if (!code.ok) return response.untyped(notFound());
			const result = store.vouch(email, code.value);
			if (!result.ok) {
				return response.untyped(result.kind === 'conflict' ? stateConflict() : notFound());
			}
			return response(200).json(store.matchOut(result.match, email));
		}),

		http.get('/api/v1/me/matches/holds', ({ request, cookies, response }) => {
			const email = guard(request, cookies);
			if (typeof email !== 'string') return response.untyped(email);
			const url = new URL(request.url);
			const page = pageQuery(url.searchParams.get('limit'), url.searchParams.get('offset'));
			if (!page.ok) return response.untyped(validationError(page.issues));
			const result = store.listMyHolds(email, page.value.limit, page.value.offset);
			return response(200).json({
				items: result.items.map(({ match, vouched }) => ({
					match: store.matchOut(match, email),
					vouched
				})),
				count: result.count
			});
		}),

		http.get('/api/v1/me/matches/disputes', ({ request, cookies, response }) => {
			const email = guard(request, cookies);
			if (typeof email !== 'string') return response.untyped(email);
			const url = new URL(request.url);
			const page = pageQuery(url.searchParams.get('limit'), url.searchParams.get('offset'));
			if (!page.ok) return response.untyped(validationError(page.issues));
			const result = store.listMyDisputes(email, page.value.limit, page.value.offset);
			return response(200).json({
				items: result.items.map((match) => store.matchOut(match, email)),
				count: result.count
			});
		}),

		// `list_my_void_disputes`: the player's matches whose void has an open dispute.
		http.get('/api/v1/me/matches/void-disputes', ({ request, cookies, response }) => {
			const email = guard(request, cookies);
			if (typeof email !== 'string') return response.untyped(email);
			const url = new URL(request.url);
			const page = pageQuery(url.searchParams.get('limit'), url.searchParams.get('offset'));
			if (!page.ok) return response.untyped(validationError(page.issues));
			const result = store.listMyVoidDisputes(email, page.value.limit, page.value.offset);
			return response(200).json({
				items: result.items.map((match) => store.matchOut(match, email)),
				count: result.count
			});
		}),

		// `list_organizer_void_disputes`: the disputed voids the account may settle. Anyone else gets
		// an empty page.
		http.get('/api/v1/me/matches/organizer-void-disputes', ({ request, cookies, response }) => {
			const email = guard(request, cookies);
			if (typeof email !== 'string') return response.untyped(email);
			const url = new URL(request.url);
			const page = pageQuery(url.searchParams.get('limit'), url.searchParams.get('offset'));
			if (!page.ok) return response.untyped(validationError(page.issues));
			const result = store.listOrganizerVoidDisputes(email, page.value.limit, page.value.offset);
			return response(200).json({
				items: result.items.map((match) => store.matchOut(match, email)),
				count: result.count
			});
		}),

		// `list_organizer_disputes`: the disputed Event matches the account may settle. Anyone else
		// gets an empty page.
		http.get('/api/v1/me/matches/organizer-disputes', ({ request, cookies, response }) => {
			const email = guard(request, cookies);
			if (typeof email !== 'string') return response.untyped(email);
			const url = new URL(request.url);
			const page = pageQuery(url.searchParams.get('limit'), url.searchParams.get('offset'));
			if (!page.ok) return response.untyped(validationError(page.issues));
			const result = store.listOrganizerDisputes(email, page.value.limit, page.value.offset);
			return response(200).json({
				items: result.items.map((match) => store.matchOut(match, email)),
				count: result.count
			});
		}),

		// `list_my_matches`: the `show` filter (422) comes before the page, as ninja reads the
		// query schemas in the order the view declares them.
		http.get('/api/v1/me/matches', ({ request, cookies, response }) => {
			const email = guard(request, cookies);
			if (typeof email !== 'string') return response.untyped(email);
			const url = new URL(request.url);
			const show = showQuery(url.searchParams.getAll('show'));
			const format = formatQuery(url.searchParams.get('format'));
			const page = pageQuery(url.searchParams.get('limit'), url.searchParams.get('offset'));
			const issues = [
				...(show.ok ? [] : show.issues),
				...(format.ok ? [] : format.issues),
				...(page.ok ? [] : page.issues)
			];
			if (!show.ok || !format.ok || !page.ok) return response.untyped(validationError(issues));
			const result = store.listMyMatches(
				email,
				show.value,
				page.value.limit,
				page.value.offset,
				format.value
			);
			return response(200).json({
				items: result.items.map((match) => store.myMatchOut(match, email)),
				count: result.count
			});
		}),

		http.get('/api/v1/me/matches/awaiting-confirmation', ({ request, cookies, response }) => {
			const email = guard(request, cookies);
			if (typeof email !== 'string') return response.untyped(email);
			const url = new URL(request.url);
			const page = pageQuery(url.searchParams.get('limit'), url.searchParams.get('offset'));
			if (!page.ok) return response.untyped(validationError(page.issues));
			const result = store.listAwaitingConfirmation(email, page.value.limit, page.value.offset);
			return response(200).json({
				items: result.items.map((match) => store.matchOut(match, email)),
				count: result.count
			});
		}),

		http.get('/api/v1/players/{code}/matches', ({ request, cookies, params, response }) => {
			const email = guard(request, cookies);
			if (typeof email !== 'string') return response.untyped(email);
			const code = normalizeCode(params.code, 'player');
			if (!code.ok) return response.untyped(notFound());
			const viewer = readViewer(request, email, code.value);
			if (typeof viewer !== 'string') return response.untyped(viewer);
			const url = new URL(request.url);
			const page = pageQuery(url.searchParams.get('limit'), url.searchParams.get('offset'));
			if (!page.ok) return response.untyped(validationError(page.issues));
			const result = store.listPlayerMatches(
				viewer,
				code.value,
				page.value.limit,
				page.value.offset
			);
			if (!result.ok) return response.untyped(notFound());
			return response(200).json({
				items: result.items.map((match) => store.matchOut(match, viewer)),
				count: result.count
			});
		}),

		http.get('/api/v1/me/player', ({ request, cookies, response }) => {
			const email = guard(request, cookies);
			if (typeof email !== 'string') return response.untyped(email);
			const player = store.playerOfAccount(email);
			if (!player) return response.untyped(notFound());
			return response(200).json(store.myPlayerOut(player));
		}),

		http.post('/api/v1/me/player', async ({ request, cookies, response }) => {
			const email = guard(request, cookies);
			if (typeof email !== 'string') return response.untyped(email);
			const body = await readJson(request);
			const shape = createSchemaIssues(body);
			if (shape.length > 0) return response.untyped(validationError(shape));
			const result = store.createMyPlayer(email, body as PlayerCreateIn);
			if (!result.ok) {
				if (result.kind === 'unverified') {
					return response.untyped(
						ninjaError(403, 'forbidden', 'Verify your email address before creating your player.')
					);
				}
				return response.untyped(validationError(result.issues));
			}
			// 200 with the player an account has already (backend ADR 0094), 201 for a new one.
			return response(result.created ? 201 : 200).json(store.myPlayerOut(result.player));
		}),

		http.get('/api/v1/me/signup-details', ({ request, cookies, response }) => {
			const email = guard(request, cookies);
			if (typeof email !== 'string') return response.untyped(email);
			const details = store.waitingSignupDetails(email);
			if (!details) {
				return response.untyped(ninjaError(404, 'not_found', SIGNUP_DETAILS_NOT_FOUND));
			}
			return response(200).json({
				first_name: details.firstName,
				last_name: details.lastName,
				birth_year: details.birthYear,
				birth_month: details.birthMonth,
				gender_division: details.genderDivision,
				city: details.city,
				region: details.region
			});
		}),

		http.patch('/api/v1/me/player', async ({ request, cookies, response }) => {
			const email = guard(request, cookies);
			if (typeof email !== 'string') return response.untyped(email);
			const body = await readJson(request);
			const shape = updateSchemaIssues(body);
			if (shape.length > 0) return response.untyped(validationError(shape));
			const player = store.playerOfAccount(email);
			if (!player) return response.untyped(notFound());
			const issues = store.updateMyPlayer(player, body as PlayerUpdateIn);
			if (issues.length > 0) return response.untyped(validationError(issues));
			return response(200).json(store.myPlayerOut(player));
		}),

		// `upload_my_player_picture`, after the `mfa_required` catch-all above and `guard`. The
		// throttle counts every request of the account and comes first. Then the form, as ninja
		// reads it before the view: no file is a 422. Then no player (404), a player who may not
		// upload (403), a file over 5 MiB (413) and a file that is not a JPEG, PNG or WebP (422).
		// The answer is the player with the new picture.
		http.post('/api/v1/me/player/picture', async ({ request, cookies, response }) => {
			const email = guard(request, cookies);
			if (typeof email !== 'string') return response.untyped(email);
			if (store.pictureUploadThrottled(email)) return response.untyped(throttledForADay());
			// A body that is not multipart has no file, the same as a form without one.
			const file = await request
				.formData()
				.then((form) => form.get('file'))
				.catch(() => null);
			if (!(file instanceof File)) {
				return response.untyped(
					validationError([{ field: 'file', code: 'missing', message: 'Field required' }])
				);
			}
			const result = store.uploadPicture(email, file);
			if (result.ok) return response(200).json(store.myPlayerOut(result.player));
			switch (result.kind) {
				case 'not_found':
					return response.untyped(notFound());
				case 'forbidden':
					return response.untyped(ninjaError(403, 'forbidden', PICTURE_UPLOAD_FORBIDDEN));
				case 'too_large':
					return response.untyped(ninjaError(413, 'too_large', PICTURE_TOO_LARGE));
				case 'invalid':
					return response.untyped(
						validationError([{ field: 'file', code: 'invalid', message: PICTURE_NOT_USABLE }])
					);
			}
		}),

		// `delete_my_player_picture`: 204 whether or not there was one, 404 with no player.
		http.delete('/api/v1/me/player/picture', ({ request, cookies, response }) => {
			const email = guard(request, cookies);
			if (typeof email !== 'string') return response.untyped(email);
			if (!store.removePicture(email)) return response.untyped(notFound());
			return response(204).empty();
		}),

		// `get_player_picture`: the made-up SVG. An unknown player, another version, a size the
		// backend does not keep and a picture hidden from the viewer all get the same 404.
		http.get(
			'/api/v1/players/{code}/picture/{version}/{size}',
			({ request, cookies, params, response }) => {
				const email = guard(request, cookies);
				if (typeof email !== 'string') return response.untyped(email);
				const code = normalizeCode(params.code, 'player');
				if (!code.ok) return response.untyped(notFound());
				const svg = store.pictureImage(code.value, params.version, params.size, email);
				if (svg === undefined) return response.untyped(notFound());
				return response.untyped(
					new HttpResponse(svg, {
						headers: { 'Content-Type': 'image/svg+xml', 'Cache-Control': 'private, no-cache' }
					})
				);
			}
		),

		// `report_player_picture`, after the `mfa_required` catch-all above and `guard`. The
		// throttle counts every request of the account and comes first, then the body (422), then
		// a picture the account can't see now, its own picture or no player (404), then an open
		// report by this account on that player's picture (409).
		http.post(
			'/api/v1/players/{code}/picture/reports',
			async ({ request, cookies, params, response }) => {
				const email = guard(request, cookies);
				if (typeof email !== 'string') return response.untyped(email);
				if (store.pictureReportThrottled(email)) return response.untyped(throttledForADay());
				const body = await readJson(request);
				const shape = pictureReportIssues(body);
				if (shape.length > 0) return response.untyped(validationError(shape));
				const { reason } = body as PictureReportIn;
				const code = normalizeCode(params.code, 'player');
				if (!code.ok) return response.untyped(notFound());
				const result = store.reportPicture(email, code.value, reason);
				if (!result.ok) {
					return response.untyped(
						result.kind === 'conflict'
							? ninjaError(409, 'picture_report_exists', PICTURE_REPORT_EXISTS)
							: notFound()
					);
				}
				const { player, createdAt } = result.report;
				return response(201).json({ player, reason, created_at: createdAt });
			}
		),

		// A hidden (inactive) player gets the same 404 as an unknown or malformed code.
		http.get('/api/v1/players/{code}', ({ request, cookies, params, response }) => {
			const email = guard(request, cookies);
			if (typeof email !== 'string') return response.untyped(email);
			const code = normalizeCode(params.code, 'player');
			if (!code.ok) return response.untyped(notFound());
			const viewer = readViewer(request, email, code.value);
			if (typeof viewer !== 'string') return response.untyped(viewer);
			const profile = store.publicProfile(code.value, viewer);
			if (!profile) return response.untyped(notFound());
			return response(200).json(profile);
		}),

		// `get_player_ratings`: an unknown or malformed code, an inactive account and ratings the
		// player keeps private all get the same 404.
		http.get('/api/v1/players/{code}/ratings', ({ request, cookies, params, response }) => {
			const email = guard(request, cookies);
			if (typeof email !== 'string') return response.untyped(email);
			const code = normalizeCode(params.code, 'player');
			if (!code.ok) return response.untyped(notFound());
			const viewer = readViewer(request, email, code.value);
			if (typeof viewer !== 'string') return response.untyped(viewer);
			const ratings = store.ratingLookupFor(code.value, viewer);
			if (!ratings) return response.untyped(notFound());
			return response(200).json(ratings);
		}),

		// `get_player_stats`: an unknown or malformed code, an inactive account and stats the
		// player keeps private all get the same 404.
		http.get('/api/v1/players/{code}/stats', ({ request, cookies, params, response }) => {
			const email = guard(request, cookies);
			if (typeof email !== 'string') return response.untyped(email);
			const code = normalizeCode(params.code, 'player');
			if (!code.ok) return response.untyped(notFound());
			const viewer = readViewer(request, email, code.value);
			if (typeof viewer !== 'string') return response.untyped(viewer);
			const stats = store.statsFor(code.value, viewer);
			if (!stats) return response.untyped(notFound());
			return response(200).json(stats);
		}),

		// `list_player_rating_history`: an unknown or malformed code and an inactive account get
		// the same 404 (no setting hides the history, ADR 0097). Paged with `limit` and `offset`.
		http.get('/api/v1/players/{code}/rating-history', ({ request, cookies, params, response }) => {
			const email = guard(request, cookies);
			if (typeof email !== 'string') return response.untyped(email);
			const code = normalizeCode(params.code, 'player');
			if (!code.ok) return response.untyped(notFound());
			const viewer = readViewer(request, email, code.value);
			if (typeof viewer !== 'string') return response.untyped(viewer);
			const url = new URL(request.url);
			const page = pageQuery(url.searchParams.get('limit'), url.searchParams.get('offset'));
			if (!page.ok) return response.untyped(validationError(page.issues));
			const history = store.ratingHistoryFor(
				code.value,
				viewer,
				page.value.limit,
				page.value.offset
			);
			if (!history) return response.untyped(notFound());
			return response(200).json(history);
		}),

		// `list_rankings`: signed-in only, one format per request, best first, optionally in a
		// region or a city in it, paged to the depth of 100 (`../rankings`).
		http.get('/api/v1/rankings', ({ request, cookies, response }) => {
			const email = guard(request, cookies);
			if (typeof email !== 'string') return response.untyped(email);
			const query = rankingQuery(new URL(request.url).searchParams);
			if (!query.ok) return response.untyped(validationError(query.issues));
			return response(200).json(rankingPage(store, query.value));
		})
	];
}
