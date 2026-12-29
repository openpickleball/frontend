import { openHttp as http, csrfValid, readJson } from '../http';
import type { components } from '../../api/generated/open';
import {
	acceptInvite,
	answerVerificationQuestion,
	changeMemberRole,
	closeOrganizer,
	createOrganizer,
	createVerificationRequest,
	grantPlatform,
	inviteMember,
	organizerInviteThrottled,
	organizerMembers,
	organizerPlatforms,
	organizerReportThrottled,
	removeMember,
	removePlatform,
	renameOrganizer,
	reportOrganizer,
	runVerificationChecks,
	setOrganizerListing,
	verificationAdmin,
	verificationChecksOut,
	verificationRequestOf,
	withdrawVerificationRequest
} from '../organizers';
import {
	csrfFailed,
	enrolledIn,
	ninjaError,
	notFound,
	stepUpRefusal,
	throttled,
	throttledForADay,
	unauthorized,
	validationError
} from '../responses';
import type { MockStore } from '../store';
import {
	UNKNOWN_APPLICATION_MESSAGE,
	applicationGrantIssues,
	organizerCreateIssues,
	organizerInviteAcceptIssues,
	organizerInviteIssues,
	organizerListingIssues,
	organizerMemberRoleIssues,
	organizerReportIssues
} from '../validation';
import { verificationRequestIssues } from '../verification-validation';

type ApplicationGrantIn = components['schemas']['ApplicationGrantIn'];
type OrganizerReportIn = components['schemas']['OrganizerReportIn'];
type OrganizerVerificationRequestIn = components['schemas']['OrganizerVerificationRequestIn'];
type OrganizerCreateIn = components['schemas']['OrganizerCreateIn'];
type OrganizerInviteIn = components['schemas']['OrganizerInviteIn'];
type OrganizerInviteAcceptIn = components['schemas']['OrganizerInviteAcceptIn'];
type OrganizerListingIn = components['schemas']['OrganizerListingIn'];
type OrganizerMemberRoleIn = components['schemas']['OrganizerMemberRoleIn'];
type OrganizerUpdateIn = components['schemas']['OrganizerUpdateIn'];

/** Fixed texts, as `apps/clubs/self_service.py` has them. */
const ORGANIZER_ADDRESS_NOT_VERIFIED = 'Verify your email address before creating an organizer.';
const ORGANIZER_CREATE_LIMIT_REACHED =
	'This account is already an admin of as many organizers as it may create.';

const INVITE_SENT = 'If the address can be invited, an invite email is on its way.';
/** The 409s of an organizer's name, listing, invites and members, by code. */
const MEMBER_CONFLICTS = {
	name_locked: 'A verified organizer cannot be renamed here. Ask a moderator to unverify it first.',
	listing_unverified: 'Only a verified organizer can be listed on openpb.org.',
	listing_age: 'Only an admin aged 18 or older can list the organizer on openpb.org.',
	open_invites_limit:
		'This organizer has too many open invites. Wait until some are accepted or expire.',
	last_admin: 'An organizer must keep at least one admin with two-factor authentication.',
	admin_account_refused: 'An admin needs an active account with a verified email address.',
	already_member: 'You are already a member of this organizer.'
} as const;

/** A refused change of an organizer's name, listing, invites or members: a 404, or a 409 with its text. */
function memberRefusal(kind: 'not_found' | keyof typeof MEMBER_CONFLICTS): Response {
	return kind === 'not_found' ? notFound() : ninjaError(409, kind, MEMBER_CONFLICTS[kind]);
}

/** The 409s of a close, by code. */
const CLOSE_CONFLICTS = {
	already_verified: 'This organizer is already verified.',
	request_open: 'This organizer already has an open verification request.',
	organizer_has_events: 'An organizer that has an event cannot be closed.',
	organizer_owns_application:
		'An organizer that owns a partner application cannot be closed. Ask a moderator to move the application first.'
} as const;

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

/**
 * The organizer operations (backend ADR 0054, 0057, 0064, 0118 and 0124, and `report_organizer`): the
 * organizer list and creation, verification requests, platforms, the name, the public listing, the close,
 * members and invites, and reports. Placed after the OPEN handlers in `createHandlers`, so the `mfa_required` and
 * agreements gates in `open.ts` run first. Their paths overlap with no handler left in `open.ts`
 * (Events, club grants, results files and an Event's matches), so the order changes no answer.
 * The rules are in `../organizers`.
 */
export function createOrganizerHandlers(store: MockStore) {
	function guard(request: Request, cookies: Record<string, string | undefined>): Response | string {
		const account = store.currentAccount();
		if (!account) return unauthorized();
		if (!csrfValid(request, cookies, store)) return csrfFailed();
		return account.email;
	}

	return [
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
			const result = createOrganizer(store, email, (body as OrganizerCreateIn).name);
			if (!result.ok) {
				return response.untyped(
					result.kind === 'unverified'
						? ninjaError(403, 'forbidden', ORGANIZER_ADDRESS_NOT_VERIFIED)
						: ninjaError(409, 'conflict', ORGANIZER_CREATE_LIMIT_REACHED)
				);
			}
			return response(201).json(result.membership);
		}),

		// `get_organizer_verification_request`: an admin member with two-factor. 404 when none is open.
		http.get(
			'/api/v1/organizer/organizers/{code}/verification-request',
			({ request, cookies, params, response }) => {
				const email = guard(request, cookies);
				if (typeof email !== 'string') return response.untyped(email);
				const admin = verificationAdmin(store, email, params.code);
				if (!admin.ok) return response.untyped(verificationRefusal(admin.kind));
				const open = verificationRequestOf(store, admin.value.organizer);
				if (!open) return response.untyped(notFound());
				return response(200).json(verificationChecksOut(store, admin.value.organizer, open));
			}
		),

		// `request_organizer_verification`: two-factor, a recent two-factor step, the form (422), then
		// 409 when the organizer is verified or already has an open request.
		http.post(
			'/api/v1/organizer/organizers/{code}/verification-request',
			async ({ request, cookies, params, response }) => {
				const email = guard(request, cookies);
				if (typeof email !== 'string') return response.untyped(email);
				const admin = verificationAdmin(store, email, params.code);
				if (!admin.ok) return response.untyped(verificationRefusal(admin.kind));
				if (!store.steppedUp()) return response.untyped(stepUpRefusal(store, email));
				const body = await readJson(request);
				const shape = verificationRequestIssues(body);
				if (shape.length > 0) return response.untyped(validationError(shape));
				const result = createVerificationRequest(
					store,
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
				const admin = verificationAdmin(store, email, params.code);
				if (!admin.ok) return response.untyped(verificationRefusal(admin.kind));
				if (!store.steppedUp()) return response.untyped(stepUpRefusal(store, email));
				const body = await readJson(request);
				const shape = verificationRequestIssues(body);
				if (shape.length > 0) return response.untyped(validationError(shape));
				const result = answerVerificationQuestion(
					store,
					email,
					params.code,
					body as OrganizerVerificationRequestIn
				);
				if (!result.ok) return response.untyped(verificationRefusal(result.kind));
				const open = verificationRequestOf(store, result.value.organizer);
				if (!open) return response.untyped(notFound());
				return response(200).json(verificationChecksOut(store, result.value.organizer, open));
			}
		),

		// `withdraw_organizer_verification_request`: two-factor, a recent two-factor step, then 204.
		// 404 when no request is open.
		http.delete(
			'/api/v1/organizer/organizers/{code}/verification-request',
			({ request, cookies, params, response }) => {
				const email = guard(request, cookies);
				if (typeof email !== 'string') return response.untyped(email);
				const admin = verificationAdmin(store, email, params.code);
				if (!admin.ok) return response.untyped(verificationRefusal(admin.kind));
				if (!store.steppedUp()) return response.untyped(stepUpRefusal(store, email));
				const result = withdrawVerificationRequest(store, email, params.code);
				if (!result.ok) return response.untyped(verificationRefusal(result.kind));
				return response(204).empty();
			}
		),

		// `check_organizer_verification_request`: runs the checks in the background (a read soon
		// after shows them). Limited per organizer, with Retry-After.
		http.post(
			'/api/v1/organizer/organizers/{code}/verification-request/checks',
			({ request, cookies, params, response }) => {
				const email = guard(request, cookies);
				if (typeof email !== 'string') return response.untyped(email);
				const result = runVerificationChecks(store, email, params.code);
				if (!result.ok) return response.untyped(verificationRefusal(result.kind));
				const open = verificationRequestOf(store, result.value.organizer);
				if (!open) return response.untyped(notFound());
				return response(202).json(verificationChecksOut(store, result.value.organizer, open));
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
				const rows = organizerPlatforms(store, email, params.code);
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
				const result = grantPlatform(store, email, params.code, application);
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
				if (!removePlatform(store, email, params.code, params.application)) {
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
				const result = renameOrganizer(store, email, params.code, name);
				if (!result.ok) return response.untyped(memberRefusal(result.kind));
				return response(200).json(result.membership);
			}
		),

		// `set_organizer_listing`: the body (422), two-factor, who may (404), then for turning it on a
		// verified organizer and an adult admin (409). No recent two-factor step needed.
		http.put(
			'/api/v1/organizer/organizers/{code}/listing',
			async ({ request, cookies, params, response }) => {
				const email = guard(request, cookies);
				if (typeof email !== 'string') return response.untyped(email);
				const body = await readJson(request);
				const shape = organizerListingIssues(body);
				if (shape.length > 0) return response.untyped(validationError(shape));
				if (!enrolledIn(store, email)) {
					return response.untyped(verificationRefusal('mfa_required'));
				}
				const { listed } = body as OrganizerListingIn;
				const result = setOrganizerListing(store, email, params.code, listed);
				if (!result.ok) return response.untyped(memberRefusal(result.kind));
				return response(200).json(result.membership);
			}
		),

		// `close_organizer`: two-factor, a recent two-factor step, who may (404), then the four 409s.
		http.post(
			'/api/v1/organizer/organizers/{code}/close',
			({ request, cookies, params, response }) => {
				const email = guard(request, cookies);
				if (typeof email !== 'string') return response.untyped(email);
				if (!enrolledIn(store, email)) {
					return response.untyped(verificationRefusal('mfa_required'));
				}
				if (!store.steppedUp()) return response.untyped(stepUpRefusal(store, email));
				const result = closeOrganizer(store, email, params.code);
				if (result.ok) return response(204).empty();
				return response.untyped(
					result.kind === 'not_found'
						? notFound()
						: ninjaError(409, result.kind, CLOSE_CONFLICTS[result.kind])
				);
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
				const rows = organizerMembers(store, email, params.code);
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
				if (organizerInviteThrottled(store, email)) return response.untyped(throttledForADay());
				const body = await readJson(request);
				const shape = organizerInviteIssues(body);
				if (shape.length > 0) return response.untyped(validationError(shape));
				if (!enrolledIn(store, email)) {
					return response.untyped(verificationRefusal('mfa_required'));
				}
				if (!store.steppedUp()) return response.untyped(stepUpRefusal(store, email));
				const invite = body as OrganizerInviteIn;
				const result = inviteMember(store, email, params.code, invite.email, invite.role);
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
				const result = changeMemberRole(store, email, params.code, params.player, role);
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
				const result = removeMember(store, email, params.code, params.player);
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
			const result = acceptInvite(store, email, key);
			if (!result.ok) return response.untyped(memberRefusal(result.kind));
			return response(200).json(result.membership);
		}),
		// `report_organizer`, after the `mfa_required` catch-all above and `guard`. The throttle
		// counts every request of the account and comes first, then the body (422), then an
		// organizer that is not verified or an account with no player (404), then an open report
		// by this account on that organizer (409).
		http.post(
			'/api/v1/organizers/{code}/reports',
			async ({ request, cookies, params, response }) => {
				const email = guard(request, cookies);
				if (typeof email !== 'string') return response.untyped(email);
				if (organizerReportThrottled(store, email)) {
					const refusal = throttled();
					refusal.headers.set('Retry-After', '86400');
					return response.untyped(refusal);
				}
				const body = await readJson(request);
				const shape = organizerReportIssues(body);
				if (shape.length > 0) return response.untyped(validationError(shape));
				const { reason } = body as OrganizerReportIn;
				const result = reportOrganizer(store, email, params.code, reason);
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
		)
	];
}
