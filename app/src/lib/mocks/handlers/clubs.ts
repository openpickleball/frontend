import type { components } from '../../api/generated/open';
import {
	acceptClubInvite,
	clubAdmins,
	clubInviteThrottled,
	clubOrganizers,
	clubReportThrottled,
	createClub,
	grantClubOrganizer,
	inviteClubAdmin,
	myClubs,
	removeClubAdmin,
	removeClubOrganizer,
	reportClub,
	updateClub,
	type ClubRefusal
} from '../clubs';
import { openHttp as http, csrfValid, readJson } from '../http';
import {
	csrfFailed,
	enrolledIn,
	ninjaError,
	notFound,
	stepUpRefusal,
	throttledForADay,
	unauthorized,
	validationError
} from '../responses';
import type { MockStore } from '../store';
import {
	clubCreateIssues,
	clubInviteIssues,
	clubOrganizerGrantIssues,
	clubReportIssues,
	clubUpdateIssues,
	organizerInviteAcceptIssues
} from '../validation';

type Schemas = components['schemas'];

/** Fixed texts, as `apps/clubs/club_self_service.py` has them. */
const ADDRESS_NOT_VERIFIED = 'Verify your email address before creating a club.';
const INVITE_SENT = 'If the address can be invited, an invite email is on its way.';
const CONFLICTS: Record<Exclude<ClubRefusal, 'not_found' | 'club_limit'>, string> = {
	create_limit: 'This account is already an admin of as many clubs as it may create.',
	open_invites_limit:
		'This club has too many open invites. Wait until some are accepted or expire.',
	last_admin: 'A club must keep at least one admin with two-factor authentication.',
	already_admin: 'You are already an admin of this club.',
	already_granted: 'This club already allows that organizer.',
	club_taken_down: 'OPEN moderators took this club down, so it cannot be changed.',
	report_open: 'You already have an open report on this club.',
	name_locked: "This club's name is in use and cannot be changed here. Ask OPEN staff to rename it."
};

const refusal = (kind: Exclude<ClubRefusal, 'club_limit'>): Response =>
	kind === 'not_found' ? notFound() : ninjaError(409, kind, CONFLICTS[kind]);

/**
 * Club self-service (backend `apps/clubs/club_api.py`): your clubs, a new one, its profile,
 * admins, invites, the organizers it allows, and a player's report of it. `get_club` is in `handlers/events.ts`. Placed
 * after the OPEN handlers in `createHandlers`, so the `mfa_required` and agreements gates in
 * `open.ts` run first. The rules are in `../clubs`.
 */
export function createClubHandlers(store: MockStore) {
	function guard(request: Request, cookies: Record<string, string | undefined>): Response | string {
		const account = store.currentAccount();
		if (!account) return unauthorized();
		if (!csrfValid(request, cookies, store)) return csrfFailed();
		return account.email;
	}

	/** An admin operation's checks before any lookup: two-factor, then a recent step of it. */
	function withoutTwoFactor(email: string, step: boolean): Response | null {
		if (!enrolledIn(store, email)) {
			return ninjaError(403, 'mfa_required', 'Two-factor authentication is required.');
		}
		return step && !store.steppedUp() ? stepUpRefusal(store, email) : null;
	}

	return [
		// `list_my_clubs`: no two-factor needed.
		http.get('/api/v1/clubs', ({ request, cookies, response }) => {
			const email = guard(request, cookies);
			if (typeof email !== 'string') return response.untyped(email);
			return response(200).json(myClubs(store, email));
		}),

		// `create_club`: the schema (422), a verified login address (403), the limit (409).
		http.post('/api/v1/clubs', async ({ request, cookies, response }) => {
			const email = guard(request, cookies);
			if (typeof email !== 'string') return response.untyped(email);
			const body = await readJson(request);
			const shape = clubCreateIssues(body);
			if (shape.length > 0) return response.untyped(validationError(shape));
			const result = createClub(store, email, body as Schemas['ClubCreateIn']);
			if (result.ok) return response(201).json(result.value);
			return response.untyped(
				result.kind === 'unverified'
					? ninjaError(403, 'forbidden', ADDRESS_NOT_VERIFIED)
					: refusal(result.kind)
			);
		}),

		// `accept_club_invite`: no two-factor needed. One 404 for every cause.
		http.post('/api/v1/clubs/invites/accept', async ({ request, cookies, response }) => {
			const email = guard(request, cookies);
			if (typeof email !== 'string') return response.untyped(email);
			const body = await readJson(request);
			const shape = organizerInviteAcceptIssues(body);
			if (shape.length > 0) return response.untyped(validationError(shape));
			const result = acceptClubInvite(store, email, (body as Schemas['ClubInviteAcceptIn']).key);
			if (!result.ok) return response.untyped(refusal(result.kind));
			return response(200).json(result.value);
		}),

		// `update_club`: no recent two-factor step needed.
		http.patch('/api/v1/clubs/{code}', async ({ request, cookies, params, response }) => {
			const email = guard(request, cookies);
			if (typeof email !== 'string') return response.untyped(email);
			const body = await readJson(request);
			const shape = clubUpdateIssues(body);
			if (shape.length > 0) return response.untyped(validationError(shape));
			const refused = withoutTwoFactor(email, false);
			if (refused) return response.untyped(refused);
			const result = updateClub(store, email, params.code, body as Schemas['ClubUpdateIn']);
			if (!result.ok) return response.untyped(refusal(result.kind));
			return response(200).json(result.value);
		}),

		// `invite_club_admin`: the limit of a day counts every request and comes first. The same
		// 202 for every address.
		http.post('/api/v1/clubs/{code}/invites', async ({ request, cookies, params, response }) => {
			const email = guard(request, cookies);
			if (typeof email !== 'string') return response.untyped(email);
			if (clubInviteThrottled(store, email)) return response.untyped(throttledForADay());
			const body = await readJson(request);
			const shape = clubInviteIssues(body);
			if (shape.length > 0) return response.untyped(validationError(shape));
			const refused = withoutTwoFactor(email, true);
			if (refused) return response.untyped(refused);
			const to = (body as Schemas['ClubInviteIn']).email;
			const result = inviteClubAdmin(store, email, params.code, to);
			if (!result.ok) return response.untyped(refusal(result.kind));
			return response(202).json({ message: INVITE_SENT });
		}),

		// `report_club`: the limit of a day counts every request and comes first. Any account with a
		// player, and no two-factor needed.
		http.post('/api/v1/clubs/{code}/reports', async ({ request, cookies, params, response }) => {
			const email = guard(request, cookies);
			if (typeof email !== 'string') return response.untyped(email);
			if (clubReportThrottled(store, email)) return response.untyped(throttledForADay());
			const body = await readJson(request);
			const shape = clubReportIssues(body);
			if (shape.length > 0) return response.untyped(validationError(shape));
			const { reason } = body as Schemas['ClubReportIn'];
			const result = reportClub(store, email, params.code, reason);
			if (!result.ok) return response.untyped(refusal(result.kind));
			const { club, createdAt } = result.value;
			return response(201).json({ club, reason, created_at: createdAt });
		}),

		http.get('/api/v1/clubs/{code}/admins', ({ request, cookies, params, response }) => {
			const email = guard(request, cookies);
			if (typeof email !== 'string') return response.untyped(email);
			const refused = withoutTwoFactor(email, false);
			if (refused) return response.untyped(refused);
			const rows = clubAdmins(store, email, params.code);
			return rows ? response(200).json(rows) : response.untyped(notFound());
		}),

		http.delete(
			'/api/v1/clubs/{code}/admins/{player}',
			({ request, cookies, params, response }) => {
				const email = guard(request, cookies);
				if (typeof email !== 'string') return response.untyped(email);
				const refused = withoutTwoFactor(email, true);
				if (refused) return response.untyped(refused);
				const result = removeClubAdmin(store, email, params.code, params.player);
				if (!result.ok) return response.untyped(refusal(result.kind));
				return response(204).empty();
			}
		),

		http.get('/api/v1/clubs/{code}/organizer-grants', ({ request, cookies, params, response }) => {
			const email = guard(request, cookies);
			if (typeof email !== 'string') return response.untyped(email);
			const refused = withoutTwoFactor(email, false);
			if (refused) return response.untyped(refused);
			const rows = clubOrganizers(store, email, params.code);
			return rows ? response(200).json(rows) : response.untyped(notFound());
		}),

		// `grant_club_organizer`: an unknown organizer is the same 404 as an unknown club.
		http.post(
			'/api/v1/clubs/{code}/organizer-grants',
			async ({ request, cookies, params, response }) => {
				const email = guard(request, cookies);
				if (typeof email !== 'string') return response.untyped(email);
				const body = await readJson(request);
				const shape = clubOrganizerGrantIssues(body);
				if (shape.length > 0) return response.untyped(validationError(shape));
				const refused = withoutTwoFactor(email, true);
				if (refused) return response.untyped(refused);
				const { organizer } = body as Schemas['ClubOrganizerGrantIn'];
				const result = grantClubOrganizer(store, email, params.code, organizer);
				if (!result.ok) return response.untyped(refusal(result.kind));
				return response(201).json(result.value);
			}
		),

		http.delete(
			'/api/v1/clubs/{code}/organizer-grants/{organizer}',
			({ request, cookies, params, response }) => {
				const email = guard(request, cookies);
				if (typeof email !== 'string') return response.untyped(email);
				const refused = withoutTwoFactor(email, true);
				if (refused) return response.untyped(refused);
				if (!removeClubOrganizer(store, email, params.code, params.organizer)) {
					return response.untyped(notFound());
				}
				return response(204).empty();
			}
		)
	];
}
