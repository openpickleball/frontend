import type { components } from '../api/generated/open';
import { normalizeEmail } from '../domain/schemas';
import { looseCode } from './codes';
import {
	APPLICATION_GRANTS,
	ORGANIZERS,
	PLATFORMS,
	type FixtureApplicationGrant,
	type FixtureMembership,
	type FixtureVerificationRequest
} from './fixtures';
import { clubGrantsOf, findClub } from './clubs';
import { hasMfa } from './mfa';
import { shownAge } from './player-rules';
import type { MockAccount, MockStore } from './store';

type Schemas = components['schemas'];
type MemberRole = Schemas['MemberRole'];
type OrganizerMemberOut = Schemas['OrganizerMemberOut'];
type OrganizerApplicationOut = Schemas['OrganizerApplicationOut'];

/**
 * The organizer rules of the mock (backend `apps/clubs/self_service.py`, `apps/clubs/reports.py`,
 * `apps/partners/organizer_api.py`): reports, creating an organizer, verification requests,
 * platforms, the name, the public listing, members and invites. They take the shared store, as `passkeys.ts` does.
 * Events, club grants and an Event's matches are in `events.ts` and `event-matches.ts`, and
 * results files in `results-files.ts`. The handlers are in `handlers/organizers.ts`.
 */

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

/** Invites an account may send before it is throttled (a 429), in a day. */
export const ORGANIZER_INVITES_A_DAY = 20;

/** Open invites an organizer may have (`ORGANIZER_OPEN_INVITES_LIMIT`), and how long each lasts. */
const ORGANIZER_OPEN_INVITES_LIMIT = 50;
export const ORGANIZER_INVITE_DAYS = 7;
/** How long a new member of a verified organizer waits (`ORGANIZER_NEW_MEMBER_HOLD_HOURS`). */
const NEW_MEMBER_HOLD_HOURS = 24;
const INVITE_KEY_MAX_LENGTH = 128;
export const HOUR_MS = 60 * 60 * 1000;

/** Organizers an account may be an admin of and still create one (`ORGANIZER_CREATE_LIMIT_PER_ACCOUNT`). */
export const ORGANIZER_CREATE_LIMIT = 5;

/** `create_organizer`: the new membership, or why there is none. */
export type OrganizerCreateResult =
	{ ok: true; membership: FixtureMembership } | { ok: false; kind: 'unverified' | 'conflict' };

type OrganizerVerificationRequestIn = Schemas['OrganizerVerificationRequestIn'];
type OrganizerVerificationFormOut = Schemas['OrganizerVerificationFormOut'];
type OrganizerVerificationChecksOut = Schemas['OrganizerVerificationChecksOut'];

/** An open verification request. */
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
/** `request_organizer_verification` is limited per organizer a UTC day, shared by its admins. */
export const VERIFICATION_REQUESTS_PER_DAY = 5;

export type VerificationResult<T> =
	| { ok: true; value: T }
	| { ok: false; kind: 'mfa_required' | 'not_found' | 'conflict' | 'throttled' | 'validation' };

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

/** A change of an organizer's platforms, or why not: a 404, a 422 or a 409. */
export type PlatformGrantResult =
	| { ok: true; row: OrganizerApplicationOut }
	| { ok: false; kind: 'not_found' | 'unknown' | 'already_granted' };

/** A rename, an invite or a change of a member, or why not (`apps/clubs/self_service.py`). */
export type OrganizerRenameResult =
	{ ok: true; membership: FixtureMembership } | { ok: false; kind: 'not_found' | 'name_locked' };
export type OrganizerListingResult =
	| { ok: true; membership: FixtureMembership }
	| { ok: false; kind: 'not_found' | 'listing_unverified' | 'listing_age' };
export type OrganizerCloseResult =
	| { ok: true }
	| {
			ok: false;
			kind:
				| 'not_found'
				| 'already_verified'
				| 'request_open'
				| 'organizer_has_events'
				| 'organizer_owns_application';
	  };
export type OrganizerInviteResult =
	{ ok: true } | { ok: false; kind: 'not_found' | 'open_invites_limit' };
export type OrganizerMemberResult =
	| { ok: true; row: OrganizerMemberOut }
	| { ok: false; kind: 'not_found' | 'last_admin' | 'admin_account_refused' };
export type OrganizerInviteAcceptResult =
	{ ok: true; membership: FixtureMembership } | { ok: false; kind: 'not_found' | 'already_member' };

/** The account's membership in this organizer (the code matches loosely), or undefined. */
export const membershipOf = (
	account: MockAccount | undefined,
	organizer: string
): FixtureMembership | undefined =>
	account?.organizers?.find((m) => looseCode(m.organizer) === looseCode(organizer));

/** Is the account a new member of this organizer who still has no authority there? */
export const onHold = (account: MockAccount | undefined, organizer: string): boolean => {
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
const memberByPlayer = (
	store: MockStore,
	organizer: string,
	playerCode: string
): MockAccount | undefined =>
	store.state.accounts.find(
		(account) =>
			membershipOf(account, organizer) !== undefined &&
			looseCode(store.playerOfAccount(account.email)?.code ?? '') === looseCode(playerCode)
	);

const keepsAnAdmin = (store: MockStore, organizer: string, leaving: MockAccount): boolean =>
	store.state.accounts.some((account) => account !== leaving && actsAsAdmin(account, organizer));

const deleteSentInvites = (store: MockStore, organizer: string, sender: string): void => {
	store.state.organizerInvites = (store.state.organizerInvites ?? []).filter(
		(invite) => invite.organizer !== organizer || invite.invitedBy !== sender
	);
};

const memberOut = (
	store: MockStore,
	account: MockAccount,
	role: MemberRole,
	viewer: string
): OrganizerMemberOut => {
	const player = store.playerOfAccount(account.email);
	return {
		player: player?.code ?? null,
		display_name: player && account.active ? player.displayName : null,
		role,
		you: account.email === viewer
	};
};

// Organizer reports (`report_organizer`, backend#271)

/**
 * Count a report request of the account and say whether it is over the day's limit. Every
 * request counts, refused or not, as ninja's throttle counts them.
 */
export function organizerReportThrottled(store: MockStore, email: string): boolean {
	const counts = (store.state.organizerReportRequests ??= {});
	counts[email] = (counts[email] ?? 0) + 1;
	return counts[email] > ORGANIZER_REPORTS_A_DAY;
}

/**
 * A report of a verified organizer, by an account with a player. An unknown or unverified
 * organizer and an account with no player are the same 404. A second report while the
 * account's first on that organizer is open is a 409. Mock reports never close.
 */
export function reportOrganizer(
	store: MockStore,
	email: string,
	code: string,
	reason: Schemas['OrganizerReportReason']
): OrganizerReportResult {
	const organizer = ORGANIZERS.find((o) => looseCode(o.code) === looseCode(code));
	if (!organizer?.verified || !store.playerOfAccount(email))
		return { ok: false, kind: 'not_found' };
	const reports = (store.state.organizerReports ??= []);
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
}

// Organizer self-service (`create_organizer`, backend ADR 0054)

/**
 * A new, unverified organizer with the account as its only admin, after the body passed the
 * schema. 403 for an account whose login address is not verified, 409 once it is an admin of
 * `ORGANIZER_CREATE_LIMIT` organizers. No two-factor needed. The code is made up.
 */
export function createOrganizer(
	store: MockStore,
	email: string,
	name: string
): OrganizerCreateResult {
	const account = store.accountByEmail(email);
	if (!account?.verified) return { ok: false, kind: 'unverified' };
	const admin = (account.organizers ?? []).filter((m) => m.role === 'admin').length;
	if (admin >= ORGANIZER_CREATE_LIMIT) return { ok: false, kind: 'conflict' };
	const count = (store.state.organizerCounter = (store.state.organizerCounter ?? 0) + 1);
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
}

/**
 * The verification operations' guard: an account without two-factor gets `mfa_required`,
 * then anyone but an admin member, and an admin on the new member hold, gets 404. Gives the
 * organizer's stored code.
 */
export function verificationAdmin(
	store: MockStore,
	email: string,
	organizer: string
): VerificationResult<{ organizer: string; verified: boolean }> {
	const account = store.accountByEmail(email);
	if (!account || !hasMfa(account)) return { ok: false, kind: 'mfa_required' };
	const membership = membershipOf(account, organizer);
	if (!membership || !actsAsAdmin(account, membership.organizer)) {
		return { ok: false, kind: 'not_found' };
	}
	return {
		ok: true,
		value: { organizer: membership.organizer, verified: membership.verified }
	};
}

export function verificationRequestOf(
	store: MockStore,
	organizer: string
): MockVerificationRequest | undefined {
	const all = (store.state.verificationRequests ??= Object.fromEntries(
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
}

/** The request as `OrganizerVerificationChecksOut` shows it. A read lets running checks report. */
export function verificationChecksOut(
	store: MockStore,
	organizer: string,
	request: MockVerificationRequest
) {
	const form = request.form ?? {
		attests_honest_results: true,
		attests_void_and_unverify: true,
		clubs: [],
		event_links: ['https://example.org/events'],
		events_per_month: 4,
		matches_per_month: 40,
		note: 'A made-up request for the mock backend.',
		platform_name: '',
		submission_method: 'csv',
		website: request.website ? 'https://example.org' : ''
	};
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
		// A club deleted since, or taken down, is left out.
		form: {
			...form,
			clubs: form.clubs.filter((code) => {
				const club = findClub(store, code);
				return club !== undefined && !club.takenDown;
			})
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
}

/** The form as the backend stores it: texts trimmed, clubs by their stored codes. */
function storedForm(
	store: MockStore,
	body: OrganizerVerificationRequestIn
): OrganizerVerificationFormOut {
	return {
		attests_honest_results: body.attests_honest_results,
		attests_void_and_unverify: body.attests_void_and_unverify,
		clubs: (body.clubs ?? []).map((code) => findClub(store, code)?.code ?? code),
		event_links: body.event_links,
		events_per_month: body.events_per_month,
		matches_per_month: body.matches_per_month,
		note: body.note?.trim() ?? '',
		platform_name: body.platform_name?.trim() ?? '',
		submission_method: body.submission_method,
		website: body.website?.trim() ?? ''
	};
}

/** `request_organizer_verification` after the guard: 409 when verified or already open. */
export function createVerificationRequest(
	store: MockStore,
	email: string,
	organizer: string,
	body: OrganizerVerificationRequestIn
): VerificationResult<{ organizer: string; created_at: string }> {
	const admin = verificationAdmin(store, email, organizer);
	if (!admin.ok) return admin;
	const { organizer: code, verified } = admin.value;
	if (verified || verificationRequestOf(store, code)) return { ok: false, kind: 'conflict' };
	if ((body.clubs ?? []).some((c) => !store.club(email, c)))
		return { ok: false, kind: 'validation' };
	const sends = (store.state.verificationSends ??= {});
	if ((sends[code] ?? 0) >= VERIFICATION_REQUESTS_PER_DAY) return { ok: false, kind: 'throttled' };
	sends[code] = (sends[code] ?? 0) + 1;
	const createdAt = new Date().toISOString();
	const hasWebsite = Boolean(body.website);
	const request: MockVerificationRequest = {
		createdAt,
		domainToken: `${(store.state.counter += 1).toString(36).padStart(6, '0')}Q2xL7vNc3RkT9w`,
		website: hasWebsite,
		websiteHost: hasWebsite ? 'example.org' : null,
		form: storedForm(store, body),
		domainCheck: 'not_run',
		domainCheckedAt: null,
		listingCheck: 'not_run',
		listingsCheckedAt: null,
		question: null,
		running: 2,
		runs: 0
	};
	(store.state.verificationRequests ??= {})[code] = request;
	const membership = store.accountByEmail(email)?.organizers?.find((m) => m.organizer === code);
	if (membership) membership.verification_requested = true;
	return { ok: true, value: { organizer: code, created_at: createdAt } };
}

/**
 * `withdraw_organizer_verification_request` after the guard: closes the open request, for any
 * admin member. 404 when none is open. A withdrawal never counts against the daily limit.
 */
export function withdrawVerificationRequest(
	store: MockStore,
	email: string,
	organizer: string
): VerificationResult<{ organizer: string }> {
	const admin = verificationAdmin(store, email, organizer);
	if (!admin.ok) return admin;
	const code = admin.value.organizer;
	if (!verificationRequestOf(store, code)) return { ok: false, kind: 'not_found' };
	delete (store.state.verificationRequests ??= {})[code];
	for (const account of store.state.accounts) {
		const membership = account.organizers?.find((m) => m.organizer === code);
		if (membership) membership.verification_requested = false;
	}
	return { ok: true, value: { organizer: code } };
}

/** `check_organizer_verification_request`: the runs are limited per organizer. */
export function runVerificationChecks(
	store: MockStore,
	email: string,
	organizer: string
): VerificationResult<{ organizer: string }> {
	const admin = verificationAdmin(store, email, organizer);
	if (!admin.ok) return admin;
	const request = verificationRequestOf(store, admin.value.organizer);
	if (!request) return { ok: false, kind: 'not_found' };
	if (request.runs >= VERIFICATION_RUNS_PER_HOUR) return { ok: false, kind: 'throttled' };
	request.runs += 1;
	restartChecks(store, request);
	return { ok: true, value: { organizer: admin.value.organizer } };
}

export function restartChecks(store: MockStore, request: MockVerificationRequest) {
	request.domainCheck = 'not_run';
	request.domainCheckedAt = null;
	request.listingCheck = 'not_run';
	request.listingsCheckedAt = null;
	request.running = 2;
}

/** `update_organizer_verification_request`: only while a question is open. Any update answers it. */
export function answerVerificationQuestion(
	store: MockStore,
	email: string,
	organizer: string,
	body: OrganizerVerificationRequestIn
): VerificationResult<{ organizer: string }> {
	const admin = verificationAdmin(store, email, organizer);
	if (!admin.ok) return admin;
	const request = verificationRequestOf(store, admin.value.organizer);
	if (!request) return { ok: false, kind: 'not_found' };
	if (!request.question) return { ok: false, kind: 'conflict' };
	if ((body.clubs ?? []).some((c) => !store.club(email, c)))
		return { ok: false, kind: 'validation' };
	if (request.runs >= VERIFICATION_RUNS_PER_HOUR) return { ok: false, kind: 'throttled' };
	request.runs += 1;
	request.question = null;
	request.website = Boolean(body.website);
	request.websiteHost = request.website ? 'example.org' : null;
	request.form = storedForm(store, body);
	restartChecks(store, request);
	return { ok: true, value: { organizer: admin.value.organizer } };
}

// An organizer's platforms (`apps/partners/organizer_api.py`, backend ADR 0118)

export function applicationGrants(store: MockStore): FixtureApplicationGrant[] {
	return (store.state.applicationGrants ??= structuredClone([...APPLICATION_GRANTS]));
}

/**
 * `list_organizer_partner_applications`, after the two-factor check: what the organizer owns,
 * then what it granted, each by client ID, whatever the status. For a member in either role
 * who is not on the new member hold. Null is a 404.
 */
export function organizerPlatforms(
	store: MockStore,
	email: string,
	organizer: string
): OrganizerApplicationOut[] | null {
	const account = store.accountByEmail(email);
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
		applicationGrants(store)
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
}

/**
 * `grant_organizer_application`, after the two-factor checks: an admin of a verified organizer
 * only, then 409 for one it owns or granted, then one refusal for any that can't be granted.
 */
export function grantPlatform(
	store: MockStore,
	email: string,
	organizer: string,
	clientId: string
): PlatformGrantResult {
	const admin = verificationAdmin(store, email, organizer);
	if (!admin.ok || !admin.value.verified) return { ok: false, kind: 'not_found' };
	const code = admin.value.organizer;
	const platform = PLATFORMS.find((p) => p.clientId === clientId);
	if (!platform) return { ok: false, kind: 'unknown' };
	const rows = organizerPlatforms(store, email, code) ?? [];
	if (rows.some((row) => row.application === clientId)) {
		return { ok: false, kind: 'already_granted' };
	}
	if (platform.status !== 'active') return { ok: false, kind: 'unknown' };
	const grantedAt = new Date().toISOString();
	applicationGrants(store).push({ organizer: code, clientId, grantedAt });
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
}

/** `remove_organizer_application_grant`: an admin, verified or not. False is a 404. */
export function removePlatform(
	store: MockStore,
	email: string,
	organizer: string,
	clientId: string
): boolean {
	const admin = verificationAdmin(store, email, organizer);
	if (!admin.ok) return false;
	const rows = applicationGrants(store);
	const kept = rows.filter(
		(grant) => grant.organizer !== admin.value.organizer || grant.clientId !== clientId
	);
	store.state.applicationGrants = kept;
	return kept.length < rows.length;
}

// An organizer's name, members and invites (backend ADR 0054 and 0057)

/** `update_organizer`, after the schema and two-factor checks. */
export function renameOrganizer(
	store: MockStore,
	email: string,
	organizer: string,
	name: string
): OrganizerRenameResult {
	const admin = verificationAdmin(store, email, organizer);
	if (!admin.ok) return { ok: false, kind: 'not_found' };
	const { organizer: code, verified } = admin.value;
	if (verified) return { ok: false, kind: 'name_locked' };
	return { ok: true, membership: changeOrganizer(store, email, code, { name: name.trim() }) };
}

/** A change of the organizer itself, so each member's membership shows it. Gives the account's own. */
function changeOrganizer(
	store: MockStore,
	email: string,
	code: string,
	change: Partial<Pick<FixtureMembership, 'name' | 'listed'>>
): FixtureMembership {
	for (const account of store.state.accounts) {
		const membership = membershipOf(account, code);
		if (membership) Object.assign(membership, change);
	}
	return structuredClone(membershipOf(store.accountByEmail(email), code) as FixtureMembership);
}

/** The backend's `_adult`: 18 or older. No player, or no birth year and month, is not. */
function isAdult(store: MockStore, email: string): boolean {
	const { birthYear = null, birthMonth = null } = store.playerOfAccount(email) ?? {};
	return birthYear !== null && birthMonth !== null && shownAge(birthYear, birthMonth) !== null;
}

/**
 * `set_organizer_listing` (backend ADR 0124), after the schema and two-factor checks. Only turning
 * it on needs a verified organizer and an adult admin, checked every time.
 */
export function setOrganizerListing(
	store: MockStore,
	email: string,
	organizer: string,
	listed: boolean
): OrganizerListingResult {
	const admin = verificationAdmin(store, email, organizer);
	if (!admin.ok) return { ok: false, kind: 'not_found' };
	const { organizer: code, verified } = admin.value;
	if (listed && !verified) return { ok: false, kind: 'listing_unverified' };
	if (listed && !isAdult(store, email)) return { ok: false, kind: 'listing_age' };
	return { ok: true, membership: changeOrganizer(store, email, code, { listed }) };
}

/**
 * `close_organizer` (backend ADR 0054 as amended), after the two-factor checks. Only one that is not
 * in use, checked in the backend's order. Everything that names it goes, for every account.
 */
export function closeOrganizer(
	store: MockStore,
	email: string,
	organizer: string
): OrganizerCloseResult {
	const admin = verificationAdmin(store, email, organizer);
	if (!admin.ok) return { ok: false, kind: 'not_found' };
	const { organizer: code, verified } = admin.value;
	const { state } = store;
	if (verified) return { ok: false, kind: 'already_verified' };
	if (verificationRequestOf(store, code)) return { ok: false, kind: 'request_open' };
	if (state.events.some((event) => event.organizer === code)) {
		return { ok: false, kind: 'organizer_has_events' };
	}
	if (PLATFORMS.some((platform) => platform.owner === code)) {
		return { ok: false, kind: 'organizer_owns_application' };
	}
	const others = <T extends { organizer: string }>(rows: readonly T[]): T[] =>
		rows.filter((row) => row.organizer !== code);
	state.organizerInvites = others(state.organizerInvites ?? []);
	state.clubGrants = others(clubGrantsOf(store));
	state.applicationGrants = others(applicationGrants(store));
	for (const account of state.accounts) store.removeMembership(account.email, code);
	return { ok: true };
}

/** `list_organizer_members`: admins first, then by player code, no player last. Null: 404. */
export function organizerMembers(
	store: MockStore,
	email: string,
	organizer: string
): OrganizerMemberOut[] | null {
	const admin = verificationAdmin(store, email, organizer);
	if (!admin.ok) return null;
	return store.state.accounts
		.flatMap((account) => {
			const membership = membershipOf(account, admin.value.organizer);
			return membership ? [memberOut(store, account, membership.role, email)] : [];
		})
		.sort((a, b) => {
			if (a.role !== b.role) return a.role === 'admin' ? -1 : 1;
			if (a.player === null || b.player === null) {
				return Number(a.player === null) - Number(b.player === null);
			}
			return a.player < b.player ? -1 : 1;
		});
}

/** Count an invite request and say whether it is past the account's limit of a day. */
export function organizerInviteThrottled(store: MockStore, email: string): boolean {
	const counts = (store.state.organizerInviteRequests ??= {});
	counts[email] = (counts[email] ?? 0) + 1;
	return counts[email] > ORGANIZER_INVITES_A_DAY;
}

/**
 * `invite_organizer_member`, after the schema and two-factor checks. A member's address gets
 * no email, and the answer never says so. An invite replaces the open one to its address.
 */
export function inviteMember(
	store: MockStore,
	email: string,
	organizer: string,
	to: string,
	role: MemberRole
): OrganizerInviteResult {
	const admin = verificationAdmin(store, email, organizer);
	if (!admin.ok) return { ok: false, kind: 'not_found' };
	const code = admin.value.organizer;
	const address = normalizeEmail(to);
	const open = (store.state.organizerInvites ?? []).filter(
		(invite) => Date.parse(invite.expiresAt) > Date.now()
	);
	const ours = open.filter((invite) => invite.organizer === code);
	const earlier = ours.find((invite) => invite.email === address);
	if (!earlier && ours.length >= ORGANIZER_OPEN_INVITES_LIMIT) {
		return { ok: false, kind: 'open_invites_limit' };
	}
	if (membershipOf(store.accountByEmail(address), code)) return { ok: true };
	const key = `mock-invite-${store.nextCounter()}`.padEnd(43, '0');
	store.state.organizerInvites = [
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
	store.state.outbox.push({ kind: 'organizer_invite', to: address, key });
	return { ok: true };
}

/** `change_organizer_member_role`, after the schema and two-factor checks. */
export function changeMemberRole(
	store: MockStore,
	email: string,
	organizer: string,
	playerCode: string,
	role: MemberRole
): OrganizerMemberResult {
	const admin = verificationAdmin(store, email, organizer);
	if (!admin.ok) return { ok: false, kind: 'not_found' };
	const code = admin.value.organizer;
	const target = memberByPlayer(store, code, playerCode);
	const membership = membershipOf(target, code);
	if (!target || !membership) return { ok: false, kind: 'not_found' };
	const demoted = membership.role === 'admin' && role !== 'admin';
	if (demoted && !keepsAnAdmin(store, code, target)) return { ok: false, kind: 'last_admin' };
	if (role === 'admin' && membership.role !== 'admin' && !(target.active && target.verified)) {
		return { ok: false, kind: 'admin_account_refused' };
	}
	if (demoted) deleteSentInvites(store, code, target.email);
	membership.role = role;
	return { ok: true, row: memberOut(store, target, role, email) };
}

/** `remove_organizer_member`, after the two-factor checks: the row as it was, or why not. */
export function removeMember(
	store: MockStore,
	email: string,
	organizer: string,
	playerCode: string
): OrganizerMemberResult {
	const admin = verificationAdmin(store, email, organizer);
	if (!admin.ok) return { ok: false, kind: 'not_found' };
	const code = admin.value.organizer;
	const target = memberByPlayer(store, code, playerCode);
	const membership = membershipOf(target, code);
	if (!target || !membership) return { ok: false, kind: 'not_found' };
	if (membership.role === 'admin' && !keepsAnAdmin(store, code, target)) {
		return { ok: false, kind: 'last_admin' };
	}
	const row = memberOut(store, target, membership.role, email);
	deleteSentInvites(store, code, target.email);
	store.removeMembership(target.email, code);
	return { ok: true, row };
}

/**
 * `accept_organizer_invite`: one 404 for every cause. A member's own invite is used up. A new
 * member of a verified organizer starts on hold, and no answer says so.
 */
export function acceptInvite(
	store: MockStore,
	email: string,
	key: string
): OrganizerInviteAcceptResult {
	const account = store.accountByEmail(email);
	const invites = store.state.organizerInvites ?? [];
	const invite =
		key.length > 0 && key.length <= INVITE_KEY_MAX_LENGTH
			? invites.find((i) => i.key === key && Date.parse(i.expiresAt) > Date.now())
			: undefined;
	const sender = invite && store.accountByEmail(invite.invitedBy);
	const given = invite && membershipOf(sender, invite.organizer);
	if (
		!invite ||
		!given ||
		invite.email !== email ||
		!account?.verified ||
		!actsAsAdmin(sender, invite.organizer) ||
		!store.playerOfAccount(email)
	) {
		return { ok: false, kind: 'not_found' };
	}
	store.state.organizerInvites = invites.filter((i) => i !== invite);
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
}
