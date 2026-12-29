import type { components } from '../api/generated/open';
import { buildCode } from '../domain/codes';
import { normalizeEmail } from '../domain/schemas';
import { looseCode } from './codes';
import { CLUBS, ORGANIZERS, type FixtureClub } from './fixtures';
import { overDailyLimit } from './limits';
import { hasMfa } from './mfa';
import type { MockAccount, MockStore } from './store';

type Schemas = components['schemas'];
type ClubOut = Schemas['ClubOut'];
type ClubPageOut = Schemas['ClubPageOut'];
type ClubReportReason = Schemas['ClubReportReason'];
type ClubAdminOut = Schemas['ClubAdminOut'];
type ClubCreateIn = Schemas['ClubCreateIn'];
type ClubUpdateIn = Schemas['ClubUpdateIn'];

/**
 * The club rules of the mock (backend `apps/clubs/club_self_service.py`): creating a club, its
 * profile, admins and invites, and the organizers it allows. They take the shared store, as
 * `organizers.ts` does. What an organizer reads of its clubs is in `events.ts`, from the same
 * clubs and grants. The handlers are in `handlers/clubs.ts`.
 */

/** Clubs an account may be an admin of and still create one (`CLUB_CREATE_LIMIT_PER_ACCOUNT`). */
export const CLUB_CREATE_LIMIT = 5;
/** Invites an account may send before it is throttled (a 429), in a day. */
export const CLUB_INVITES_A_DAY = 20;
/** Reports of clubs an account may send before it is throttled (a 429), in a day. */
export const CLUB_REPORTS_A_DAY = 5;
/** Open invites a club may have (`CLUB_OPEN_INVITES_LIMIT`), and how long each lasts. */
const CLUB_OPEN_INVITES_LIMIT = 50;
export const CLUB_INVITE_MS = 7 * 24 * 60 * 60 * 1000;

/** A club that lets an organizer name it (`ClubOrganizerGrant`). */
export type MockClubGrant = { club: string; organizer: string; createdAt: string };

/** An open invite to be an admin of a club. `invitedBy` is the sender's account key. */
export type MockClubInvite = {
	club: string;
	email: string;
	key: string;
	invitedBy: string;
	expiresAt: string;
};

/** An open report of a club to OPEN Moderators. Mock reports never close. */
export type MockClubReport = {
	email: string;
	club: string;
	reason: ClubReportReason;
	createdAt: string;
};

/** A refused club operation, by its code. */
export type ClubRefusal =
	| 'not_found'
	| 'create_limit'
	| 'name_locked'
	| 'open_invites_limit'
	| 'last_admin'
	| 'already_admin'
	| 'already_granted'
	| 'club_taken_down'
	| 'report_open';
type Result<T, K extends ClubRefusal | 'unverified' = ClubRefusal> =
	{ ok: true; value: T } | { ok: false; kind: K };

const refuse = <K extends ClubRefusal | 'unverified'>(kind: K) => ({ ok: false, kind }) as const;

/** Every club, the ones made here included. Built from the fixtures on first use. */
export function clubsOf(store: MockStore): FixtureClub[] {
	return (store.state.clubs ??= structuredClone([...CLUBS]));
}

/** Which club allows which organizer. Built from the fixtures on first use. */
export function clubGrantsOf(store: MockStore): MockClubGrant[] {
	return (store.state.clubGrants ??= ORGANIZERS.flatMap((organizer) =>
		organizer.clubGrants.map((grant) => ({ ...grant, organizer: organizer.code }))
	));
}

/** Whether the club allows this organizer to name it. Both are stored codes. */
export const clubAllows = (store: MockStore, club: string, organizer: string): boolean =>
	clubGrantsOf(store).some((grant) => grant.club === club && grant.organizer === organizer);

export const findClub = (store: MockStore, code: string): FixtureClub | undefined =>
	clubsOf(store).find((club) => looseCode(club.code) === looseCode(code));

const clubOut = ({ code, name, city, region, takenDown }: FixtureClub): ClubOut => ({
	club: code,
	name,
	city,
	region,
	picture: null,
	taken_down: takenDown ?? false
});

/**
 * `get_club`: any signed-in account. Null for an unknown code (404), and for a club that moderators
 * took down, except for its admins, with two-factor or without. The mock has no members yet.
 */
export function club(store: MockStore, email: string, code: string): ClubPageOut | null {
	const found = findClub(store, code);
	if (!found || (found.takenDown && !isAdmin(store.accountByEmail(email), found.code))) return null;
	return { ...clubOut(found), member_count: 0, is_member: false };
}

const isAdmin = (account: MockAccount | undefined, club: string): boolean =>
	account?.clubs?.includes(club) === true;

/** The backend's `_is_club_admin`: active, an admin there, with two-factor. */
const actsAsAdmin = (account: MockAccount | undefined, club: string): boolean =>
	account?.active === true && hasMfa(account) && isAdmin(account, club);

/** The club, when the account acts as its admin. Anyone else gets the same 404. */
function managedClub(store: MockStore, email: string, code: string): FixtureClub | undefined {
	const found = findClub(store, code);
	return found && actsAsAdmin(store.accountByEmail(email), found.code) ? found : undefined;
}

/** As `managedClub`, for a change that a club refuses while its page is taken down. */
function changeableClub(
	store: MockStore,
	email: string,
	code: string
): Result<FixtureClub, 'not_found' | 'club_taken_down'> {
	const managed = managedClub(store, email, code);
	if (!managed) return refuse('not_found');
	return managed.takenDown ? refuse('club_taken_down') : { ok: true, value: managed };
}

/** `list_my_clubs`: by OPEN Code, with no two-factor needed. */
export function myClubs(store: MockStore, email: string): ClubOut[] {
	const account = store.accountByEmail(email);
	return clubsOf(store)
		.filter((club) => isAdmin(account, club.code))
		.sort((a, b) => (a.code < b.code ? -1 : 1))
		.map(clubOut);
}

/** `create_club`, after the schema: a verified address, then the limit of an account. */
export function createClub(
	store: MockStore,
	email: string,
	body: ClubCreateIn
): Result<ClubOut, 'unverified' | 'create_limit'> {
	const account = store.accountByEmail(email);
	if (!account?.verified) return refuse('unverified');
	if ((account.clubs?.length ?? 0) >= CLUB_CREATE_LIMIT) return refuse('create_limit');
	const count = (store.state.clubCounter = (store.state.clubCounter ?? 0) + 1);
	const made: FixtureClub = {
		code: buildCode('club', `M0CK${String(count).padStart(3, '0')}`),
		name: body.name.trim(),
		city: (body.city ?? '').trim(),
		region: (body.region ?? '').trim()
	};
	clubsOf(store).push(made);
	(account.clubs ??= []).push(made.code);
	return { ok: true, value: clubOut(made) };
}

/** Whether an Event or a match names the club. The mock has no home clubs. */
const isNamed = (store: MockStore, club: string): boolean =>
	store.state.events.some((event) => event.club === club) ||
	store.state.matches.some((match) => match.club?.code === club);

/** `update_club`, after the schema and two-factor checks. A refused name changes nothing. */
export function updateClub(
	store: MockStore,
	email: string,
	code: string,
	body: ClubUpdateIn
): Result<ClubOut, 'not_found' | 'club_taken_down' | 'name_locked'> {
	const changeable = changeableClub(store, email, code);
	if (!changeable.ok) return changeable;
	const managed = changeable.value;
	const name = body.name?.trim() ?? managed.name;
	if (name !== managed.name && isNamed(store, managed.code)) return refuse('name_locked');
	managed.name = name;
	managed.city = body.city?.trim() ?? managed.city;
	managed.region = body.region?.trim() ?? managed.region;
	return { ok: true, value: clubOut(managed) };
}

/** `list_club_admins`, after the two-factor check. Null is a 404. */
export function clubAdmins(store: MockStore, email: string, code: string): ClubAdminOut[] | null {
	const managed = managedClub(store, email, code);
	if (!managed) return null;
	return store.state.accounts
		.filter((account) => isAdmin(account, managed.code))
		.map((account) => {
			const player = store.playerOfAccount(account.email);
			return {
				player: player?.code ?? null,
				display_name: player && account.active ? player.displayName : null,
				you: account.email === email
			};
		})
		.sort((a, b) => {
			if (a.player === null || b.player === null) {
				return Number(a.player === null) - Number(b.player === null);
			}
			return a.player < b.player ? -1 : 1;
		});
}

/** Takes an account out of a club, with the invites it sent there. */
export function dropClubAdmin(store: MockStore, email: string, club: string): void {
	const account = store.accountByEmail(email);
	if (account?.clubs) account.clubs = account.clubs.filter((code) => code !== club);
	store.state.clubInvites = (store.state.clubInvites ?? []).filter(
		(invite) => invite.club !== club || invite.invitedBy !== email
	);
}

/** `remove_club_admin`, after the two-factor checks. */
export function removeClubAdmin(
	store: MockStore,
	email: string,
	code: string,
	playerCode: string
): Result<null, 'not_found' | 'last_admin'> {
	const managed = managedClub(store, email, code);
	const target =
		managed &&
		store.state.accounts.find(
			(account) =>
				isAdmin(account, managed.code) &&
				looseCode(store.playerOfAccount(account.email)?.code ?? '') === looseCode(playerCode)
		);
	if (!target) return refuse('not_found');
	const stays = store.state.accounts.some(
		(account) => account !== target && actsAsAdmin(account, managed.code)
	);
	if (!stays) return refuse('last_admin');
	dropClubAdmin(store, target.email, managed.code);
	return { ok: true, value: null };
}

/** Count an invite request and say whether it is past the account's limit of a day. */
export const clubInviteThrottled = (store: MockStore, email: string): boolean =>
	overDailyLimit((store.state.clubInviteRequests ??= {}), email, CLUB_INVITES_A_DAY);

/**
 * `invite_club_admin`, after the schema and two-factor checks. An admin's address gets no email,
 * and the answer never says so. An invite replaces the open one to its address.
 */
export function inviteClubAdmin(
	store: MockStore,
	email: string,
	code: string,
	to: string
): Result<null, 'not_found' | 'club_taken_down' | 'open_invites_limit'> {
	const changeable = changeableClub(store, email, code);
	if (!changeable.ok) return changeable;
	const managed = changeable.value;
	const address = normalizeEmail(to);
	const open = (store.state.clubInvites ?? []).filter(
		(invite) => Date.parse(invite.expiresAt) > Date.now()
	);
	const ours = open.filter((invite) => invite.club === managed.code);
	const earlier = ours.find((invite) => invite.email === address);
	if (!earlier && ours.length >= CLUB_OPEN_INVITES_LIMIT) return refuse('open_invites_limit');
	if (isAdmin(store.accountByEmail(address), managed.code)) return { ok: true, value: null };
	const key = `mock-club-invite-${store.nextCounter()}`.padEnd(43, '0');
	store.state.clubInvites = [
		...open.filter((invite) => invite !== earlier),
		{
			club: managed.code,
			email: address,
			key,
			invitedBy: email,
			expiresAt: new Date(Date.now() + CLUB_INVITE_MS).toISOString()
		}
	];
	store.state.outbox.push({ kind: 'club_invite', to: address, key });
	return { ok: true, value: null };
}

/** `accept_club_invite`: one 404 for every cause. An admin's own invite is used up. */
export function acceptClubInvite(
	store: MockStore,
	email: string,
	key: string
): Result<ClubOut, 'not_found' | 'already_admin'> {
	const account = store.accountByEmail(email);
	const invites = store.state.clubInvites ?? [];
	const invite = invites.find((i) => i.key === key && Date.parse(i.expiresAt) > Date.now());
	const found = invite && findClub(store, invite.club);
	if (
		!invite ||
		!found ||
		found.takenDown ||
		invite.email !== email ||
		!account?.verified ||
		!actsAsAdmin(store.accountByEmail(invite.invitedBy), invite.club) ||
		!store.playerOfAccount(email)
	) {
		return refuse('not_found');
	}
	store.state.clubInvites = invites.filter((i) => i !== invite);
	if (isAdmin(account, invite.club)) return refuse('already_admin');
	(account.clubs ??= []).push(invite.club);
	return { ok: true, value: clubOut(found) };
}

const grantOut = (grant: MockClubGrant): Schemas['ClubOrganizerGrantOut'] => ({
	organizer: grant.organizer,
	created_at: grant.createdAt
});

/** `list_club_organizer_grants`, after the two-factor check. Null is a 404. */
export function clubOrganizers(
	store: MockStore,
	email: string,
	code: string
): Schemas['ClubOrganizerGrantOut'][] | null {
	const managed = managedClub(store, email, code);
	if (!managed) return null;
	return clubGrantsOf(store)
		.filter((grant) => grant.club === managed.code)
		.sort((a, b) => (a.organizer < b.organizer ? -1 : 1))
		.map(grantOut);
}

/** The stored code of an organizer, made here or in the fixtures. */
function organizerCode(store: MockStore, raw: string): string | undefined {
	const wanted = looseCode(raw.replaceAll(' ', ''));
	const made = store.state.accounts.flatMap((a) => (a.organizers ?? []).map((m) => m.organizer));
	return [...ORGANIZERS.map((o) => o.code), ...made].find((code) => looseCode(code) === wanted);
}

/** `grant_club_organizer`, after the schema and two-factor checks. Verified or not. */
export function grantClubOrganizer(
	store: MockStore,
	email: string,
	code: string,
	organizer: string
): Result<Schemas['ClubOrganizerGrantOut'], 'not_found' | 'club_taken_down' | 'already_granted'> {
	const changeable = changeableClub(store, email, code);
	if (!changeable.ok) return changeable;
	const managed = changeable.value;
	const allowed = organizerCode(store, organizer);
	if (!allowed) return refuse('not_found');
	if (clubAllows(store, managed.code, allowed)) return refuse('already_granted');
	const grant = {
		club: managed.code,
		organizer: allowed,
		createdAt: new Date().toISOString()
	};
	clubGrantsOf(store).push(grant);
	return { ok: true, value: grantOut(grant) };
}

/** `remove_club_organizer_grant`, after the two-factor checks. False is a 404. */
export function removeClubOrganizer(
	store: MockStore,
	email: string,
	code: string,
	organizer: string
): boolean {
	const managed = managedClub(store, email, code);
	const rows = clubGrantsOf(store);
	const kept = rows.filter(
		(grant) => grant.club !== managed?.code || looseCode(grant.organizer) !== looseCode(organizer)
	);
	store.state.clubGrants = kept;
	return kept.length < rows.length;
}

/** Count a report request and say whether it is past the account's limit of a day. */
export const clubReportThrottled = (store: MockStore, email: string): boolean =>
	overDailyLimit((store.state.clubReportRequests ??= {}), email, CLUB_REPORTS_A_DAY);

/**
 * `report_club`, after the limit and the schema: an unknown club, one taken down (for its own admins
 * too) and an account with no player are the same 404. An admin may report a club that is up. Then a
 * 409 while the account's first is open.
 */
export function reportClub(
	store: MockStore,
	email: string,
	code: string,
	reason: ClubReportReason
): Result<MockClubReport, 'not_found' | 'report_open'> {
	const found = findClub(store, code);
	if (!found || found.takenDown || !store.playerOfAccount(email)) return refuse('not_found');
	const reports = (store.state.clubReports ??= []);
	if (reports.some((r) => r.email === email && r.club === found.code)) return refuse('report_open');
	const report = { email, club: found.code, reason, createdAt: new Date().toISOString() };
	reports.push(report);
	return { ok: true, value: report };
}
