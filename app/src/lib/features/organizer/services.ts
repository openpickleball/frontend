/**
 * The organizer's Event operations (`/api/v1/organizer/events`), the club grants a member
 * reads for the club picker, and the CSV results files (`create_results_file`,
 * `get_results_file`), the Event's matches (the list, add, correct and void), and the platforms that
 * may act for an organizer, and an organizer's name, public listing,
 * members and invites. Each throws an `AppError` when it fails.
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
	type AppError,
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
	toResultsPreview,
	toUploadPage,
	toUploadVoid,
	type EventCreateBody,
	type EventMatch,
	type EventMatchPage,
	type GameTarget,
	type Match,
	type MatchCode,
	type MatchInput,
	type OrganizerEvent,
	type OrganizerEventPage,
	type ResultsFile,
	type ResultsPreview,
	type UploadPage,
	type UploadSummary,
	type UploadVoid,
	type WinBy
} from '#lib/domain/index.js';
import {
	dropMembershipsRead,
	loadAccountState,
	session,
	takeMembership,
	withReauth,
	type OrganizerMembership
} from '#lib/features/auth/index.js';
import { matchCache, needsYou } from '#lib/features/matches/index.js';
import { matchBody } from '#lib/features/record-match/index.js';

/** How many Events one page shows, the API's default. */
export const EVENTS_PAGE_SIZE = 20;

/** The fields a change may send: only those that changed. Never null. */
export type EventChanges = OpenComponents['schemas']['EventUpdateIn'];

/** A club that allows the organizer to name it, as the club picker shows it. */
export type ClubGrant = { club: string; name: string; city: string; region: string };

/** Reads a list of the account's roles again: the memberships, or the clubs for a club's call. */
type Refresh = (options: ApiOption) => Promise<unknown>;

/**
 * Reads the memberships (or what `refresh` reads) again when `error` is `status`, then throws it.
 * Not for the agreements hold, which says nothing about them.
 */
async function refreshOn(
	status: number,
	error: unknown,
	options: ApiOption,
	refresh: Refresh = loadAccountState
): Promise<never> {
	const changed = isAppError(error) && error.status === status && !isAgreementsRequired(error);
	if (changed) await refresh(options);
	throw error;
}

type ReadAgain = { statusFor?: (error: unknown) => number; refresh?: Refresh };

/**
 * Runs `work`, and when it fails reads the memberships again if the error is a 404 (or the status
 * `statusFor` gives), then throws it. A club's call passes its own `refresh`. An account that is gone
 * gets the error as it is, with no read: its memberships are not worth reading. Each caller decides
 * what its own error means.
 */
export async function readOrRefresh<T>(
	work: () => Promise<T>,
	changed: () => boolean,
	options: ApiOption,
	{ statusFor = () => 404, refresh }: ReadAgain = {}
): Promise<T> {
	try {
		return await work();
	} catch (error) {
		if (changed()) throw error;
		return refreshOn(statusFor(error), error, options, refresh);
	}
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

/**
 * The clubs that allow the organizer to name them. Any member with two-factor may read it, except
 * one on the new member hold, who gets the same 404 as anyone else.
 */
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
export async function forThisAccount<T>(call: (changed: () => boolean) => Promise<T>): Promise<T> {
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
 * the memberships are read again, so the nav and Organize know about it. Throws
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
/** The open request's form as it stands, with clubs as OPEN Codes only. */
export type VerificationFields = ChecksDto['form'];
export type CheckState = ChecksDto['domain_check'];

/**
 * The open request as the API shows it: its form, its checks, the value to publish and the
 * question. The form may hold personal data: keep it in memory only.
 */
export type VerificationRequest = {
	organizer: string;
	createdAt: string;
	form: VerificationFields;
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
		form: dto.form,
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

/** An organizer's or a club's admin sends or answers with a recent two-factor step: `withReauth` asks for it. */
export function stepUp(): ReauthMethod[] {
	return session.mfaEnrolled === false ? ['password'] : ['code'];
}

/**
 * `request_organizer_verification`. Needs a recent two-factor step, so it runs through
 * `withReauth`. Throws `ReauthCancelled` on Cancel, an `AppError` otherwise and `AccountChanged`
 * when another account signed in meanwhile. On success the memberships are read again, so the
 * Organize page knows the request is open.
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

/**
 * `withdraw_organizer_verification_request`. Needs a recent two-factor step, so it runs through
 * `withReauth`. Throws `ReauthCancelled` on Cancel, an `AppError` otherwise (404 when no request is
 * open) and `AccountChanged` when another account signed in meanwhile. On success the memberships
 * are read again, so Organize knows no request is open.
 */
export async function withdrawVerification(
	organizer: string,
	options: ApiOption = {}
): Promise<void> {
	const { api = appApi } = options;
	return forThisAccount(async (changed) => {
		await withReauth(
			() =>
				unwrap(
					api.open.DELETE('/api/v1/organizer/organizers/{code}/verification-request', {
						params: { path: { code: organizer } }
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
	return forThisAccount((changed) =>
		readOrRefresh(
			() =>
				unwrap(
					api.open.GET('/api/v1/organizer/organizers/{code}/partner-applications', {
						params: { path: { code: organizer } }
					})
				),
			changed,
			options
		)
	);
}

/**
 * Sends an admin's change for the organizer: a grant, or an invite. It needs a recent two-factor step, so it runs through
 * `withReauth`. Throws `ReauthCancelled` on Cancel, `AccountChanged` when another account signed in
 * meanwhile, and an `AppError` otherwise. A 404 reads the memberships again first, as the account
 * may not be an admin any more, or the organizer not verified.
 */
async function changeAsAdmin<T>(send: () => Promise<T>, options: ApiOption): Promise<T> {
	return forThisAccount((changed) =>
		readOrRefresh(() => withReauth(send, { only: stepUp() }), changed, options)
	);
}

/** `grant_organizer_application`: the platform may act for the organizer at once. Gives its row. */
export async function grantPlatform(
	organizer: string,
	application: string,
	options: ApiOption = {}
): Promise<OrganizerPlatform> {
	const { api = appApi } = options;
	return changeAsAdmin(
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
	await changeAsAdmin(
		() =>
			unwrap(
				api.open.DELETE('/api/v1/organizer/organizers/{code}/application-grants/{application}', {
					params: { path: { code: organizer, application } }
				})
			),
		options
	);
}

// An organizer's name, members and invites (`/organizer/members/[code]` and
// `/organizer/invites/[key]`, #517, backend ADR 0054 and 0057)

export type OrganizerMember = OpenComponents['schemas']['OrganizerMemberOut'];
export type MemberRole = OpenComponents['schemas']['MemberRole'];

/**
 * `update_organizer`: the new name, which the memberships then have everywhere. It needs two-factor,
 * but no recent step. A 404, or a 409 for an organizer OPEN verified meanwhile, reads the memberships
 * again first.
 */
export async function renameOrganizer(
	organizer: string,
	name: string,
	options: ApiOption = {}
): Promise<void> {
	const { api = appApi } = options;
	return forThisAccount((changed) =>
		readOrRefresh(
			async () => {
				const membership = await unwrap(
					api.open.PATCH('/api/v1/organizer/organizers/{code}', {
						params: { path: { code: organizer } },
						body: { name }
					})
				);
				if (!changed()) takeMembership(membership);
			},
			changed,
			options,
			{ statusFor: (error) => (isAppError(error) && error.code === 'name_locked' ? 409 : 404) }
		)
	);
}

/**
 * The account's membership of one organizer as the backend has it now, which the app then shows too.
 * Another admin can have changed the organizer. Null when the account is no member any more, and then
 * the account state is read again. A failed read throws and leaves the list as it was.
 */
export async function freshMembership(
	organizer: string,
	options: ApiOption = {}
): Promise<OrganizerMembership | null> {
	return forThisAccount(async (changed) => {
		const all = await readMemberships(options);
		const membership = all.find((m) => m.organizer === organizer) ?? null;
		if (changed()) return membership;
		if (membership) takeMembership(membership);
		else await loadAccountState(options);
		return membership;
	});
}

/**
 * `set_organizer_listing`: puts the organizer on the public list on openpb.org, or takes it off. The
 * memberships then have the answer everywhere. It needs two-factor, but no recent step. A 404, or a
 * 409 for an organizer OPEN does not verify any more, reads the memberships again first. With no
 * clear answer the backend may have made the change, so the membership is read again and decides.
 */
export async function setOrganizerListing(
	organizer: string,
	listed: boolean,
	options: ApiOption = {}
): Promise<void> {
	const { api = appApi } = options;
	return forThisAccount(async (changed) => {
		try {
			const membership = await unwrap(
				api.open.PUT('/api/v1/organizer/organizers/{code}/listing', {
					params: { path: { code: organizer } },
					body: { listed }
				})
			);
			if (!changed()) takeMembership(membership);
		} catch (error) {
			if (changed()) throw error;
			if (isAppError(error) && isUnclear(error)) {
				const now = await freshMembership(organizer, options).catch(() => null);
				if (now?.listed === listed) return;
				throw error;
			}
			const unverified = isAppError(error) && error.code === 'listing_unverified';
			await refreshOn(unverified ? 409 : 404, error, options);
		}
	});
}

/** After a close with this error the backend may have closed it. A failed check before it was sent is none. */
export const isUnclearClose = (error: AppError): boolean =>
	isUnclear(error) && error.code !== 'two_factor_unread';

/**
 * `close_organizer`: closes an organizer that is not in use, for good. It needs a recent two-factor
 * step. `closed` is the backend's 204. After a 404, or with no clear answer, the memberships decide:
 * `gone` when it is not in them any more, and otherwise the error is thrown. A 409 for a verified
 * organizer or an open request reads the membership again first. Throws `ReauthCancelled` on Cancel
 * and `AccountChanged` when another account signed in meanwhile.
 *
 * `check` runs before every send, the one after "Confirm it's you" too. When it throws, nothing is
 * sent, and its error is thrown as it is: it says nothing about the close.
 *
 * It never takes the membership out of the session: the page would show as not found before the
 * caller could leave it.
 */
export async function closeOrganizer(
	organizer: string,
	options: ApiOption & { check?: () => Promise<void> } = {}
): Promise<'closed' | 'gone'> {
	const { api = appApi, check } = options;
	return forThisAccount(async (changed) => {
		let checking = false;
		try {
			await withReauth(
				async () => {
					checking = true;
					await check?.();
					checking = false;
					// As `removeMember`: a read that is out can see the close first, or bring the row back.
					dropMembershipsRead();
					return unwrap(
						api.open.POST('/api/v1/organizer/organizers/{code}/close', {
							params: { path: { code: organizer } }
						})
					);
				},
				{ only: stepUp() }
			);
			return 'closed';
		} catch (error) {
			if (changed() || checking || !isAppError(error)) throw error;
			if (error.code === 'already_verified' || error.code === 'request_open') {
				await freshMembership(organizer, options).catch(() => null);
			} else if (error.kind === 'not_found' || isUnclearClose(error)) {
				const all = await readMemberships(options).catch(() => null);
				if (all && !changed()) {
					const now = all.find((m) => m.organizer === organizer);
					if (!now) return 'gone';
					takeMembership(now);
				}
			}
			throw error;
		}
	});
}

/** The members, in the backend's order. A 404 reads the memberships again first. */
export async function listMembers(
	organizer: string,
	options: ApiOption = {}
): Promise<OrganizerMember[]> {
	const { api = appApi } = options;
	return forThisAccount((changed) =>
		readOrRefresh(
			() =>
				unwrap(
					api.open.GET('/api/v1/organizer/organizers/{code}/members', {
						params: { path: { code: organizer } }
					})
				),
			changed,
			options
		)
	);
}

/**
 * `invite_organizer_member`. The backend answers the same for every address, so this gives nothing
 * back: nothing may say whether the address has an account, is a member or was invited before.
 */
export async function inviteMember(
	organizer: string,
	email: string,
	role: MemberRole,
	options: ApiOption = {}
): Promise<void> {
	const { api = appApi } = options;
	await changeAsAdmin(
		() =>
			unwrap(
				api.open.POST('/api/v1/organizer/organizers/{code}/invites', {
					params: { path: { code: organizer } },
					body: { email, role }
				})
			),
		options
	);
}

/**
 * `change_organizer_member_role`: gives the changed row. A change of your own role changes your
 * membership at once. A 404 can mean that the member is gone or that the account may not change it:
 * read the list to tell.
 */
export async function changeMemberRole(
	organizer: string,
	player: string,
	role: MemberRole,
	{ api = appApi }: ApiOption = {}
): Promise<OrganizerMember> {
	return forThisAccount(async (changed) => {
		const row = await withReauth(
			() =>
				unwrap(
					api.open.PATCH('/api/v1/organizer/organizers/{code}/members/{player}', {
						params: { path: { code: organizer, player } },
						body: { role }
					})
				),
			{ only: stepUp() }
		);
		const own = session.organizers?.find((m) => looseCode(m.organizer) === looseCode(organizer));
		if (row.you && own && !changed()) takeMembership({ ...own, role: row.role });
		return row;
	});
}

/**
 * `remove_organizer_member`. It never reads the memberships, not even after you removed yourself,
 * and drops a read that is out: the page would show as not found before the caller could leave it. A 404 means what it does for
 * `changeMemberRole`.
 */
export async function removeMember(
	organizer: string,
	player: string,
	{ api = appApi }: ApiOption = {}
): Promise<void> {
	await forThisAccount(() =>
		withReauth(
			() => {
				// A code that was just confirmed started such a read. It can see the removal first.
				dropMembershipsRead();
				return unwrap(
					api.open.DELETE('/api/v1/organizer/organizers/{code}/members/{player}', {
						params: { path: { code: organizer, player } }
					})
				);
			},
			{ only: stepUp() }
		)
	);
}

/** The account's memberships as they are now, without changing the ones the app shows. */
export async function readMemberships({ api = appApi }: ApiOption = {}): Promise<
	OrganizerMembership[]
> {
	return forThisAccount(() => unwrap(api.open.GET('/api/v1/organizer/organizers')));
}

/** What accepting an invite gives: an organizer's membership, or a club. */
type InviteKind<T> = {
	/** Sends the key, in the request's body only. */
	send: () => Promise<T>;
	/** The 409 for an account that has it already. */
	alreadyCode: string;
	/** All the account has of this kind now. */
	readAll: () => Promise<T[]>;
	codeOf: (item: T) => string;
	/** Gives the app the new one. `changed`: another account signed in, so after a wait it gets nothing. */
	learn: (item: T, changed: () => boolean) => Promise<void>;
	/** Reads all of this kind again after `alreadyCode`. The memberships when left out. */
	refresh?: Refresh;
};

/**
 * Accepts an invite and gives what the account got. `known` has the codes of what it had right before
 * its first try, read from the backend then. When no clear answer came, what it has now decides: one
 * that is new means the invite was accepted. A 404 is the backend's refusal, except after an earlier
 * try with no clear answer (`retry`): the key works once, so that try can have used it.
 */
export async function acceptOnce<T>(
	{ send, alreadyCode, readAll, codeOf, learn, refresh }: InviteKind<T>,
	known: readonly string[],
	{ retry = false, ...options }: ApiOption & { retry?: boolean }
): Promise<T> {
	return forThisAccount(async (changed) => {
		let got: T;
		try {
			got = await send();
		} catch (error) {
			if (changed() || !isAppError(error)) throw error;
			if (error.code === alreadyCode) return refreshOn(409, error, options, refresh);
			const usedUp = retry && error.kind === 'not_found';
			if (!usedUp && !isUnclear(error)) throw error;
			const now = await readAll().catch((cause: unknown) => {
				// A 404 says nothing yet here, so the failed read is the one to try again after.
				throw usedUp ? cause : error;
			});
			const found = now.find((item) => !known.includes(codeOf(item)));
			if (!found) throw error;
			got = found;
		}
		if (!changed()) await learn(got, changed);
		return got;
	});
}

/** `accept_organizer_invite`, as `acceptOnce` says: gives the new membership. */
export async function acceptInvite(
	key: string,
	known: readonly string[],
	options: ApiOption & { retry?: boolean } = {}
): Promise<OrganizerMembership> {
	const { api = appApi } = options;
	return acceptOnce(
		{
			send: () => unwrap(api.open.POST('/api/v1/organizer/invites/accept', { body: { key } })),
			alreadyCode: 'already_member',
			readAll: () => readMemberships({ api }),
			codeOf: (membership) => membership.organizer,
			learn: async (joined) => {
				if (session.organizers === null || session.organizersFailed)
					await loadAccountState({ api });
				else takeMembership(joined);
			}
		},
		known,
		options
	);
}

/** Did a call fail with no clear answer? Then the backend may have done what it was asked. */
export const isUnclear = (error: AppError): boolean =>
	error.kind === 'network' || error.kind === 'server';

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
export const looseCode = (code: string): string => code.toUpperCase().replaceAll('-', '');

const lastKnownMembership = new Map<string, OrganizerMembership>();
// Only a page that stayed signed in may fall back, so a sign out or another account clears it.
session.onLeaveSignedIn(() => lastKnownMembership.clear());

/**
 * The signed-in account's membership of one organizer, found by a loose code, or null when it has
 * none. A failed read of the memberships leaves none, which is not the member leaving, so then this
 * keeps the membership it last saw for this account. Display only: the backend decides.
 */
export function membershipFor(code: string): OrganizerMembership | null {
	const wanted = looseCode(code);
	const key = `${session.email ?? ''}|${wanted}`;
	const found = session.organizers?.find((m) => looseCode(m.organizer) === wanted);
	if (found) lastKnownMembership.set(key, found);
	return found ?? (session.organizersFailed ? (lastKnownMembership.get(key) ?? null) : null);
}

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
	return forThisAccount((changed) =>
		readOrRefresh(
			async () =>
				toEventMatchPage(
					await unwrap(
						api.open.GET('/api/v1/organizer/events/{code}/matches', {
							params: { path: { code: event }, query: { limit, offset } }
						})
					)
				),
			changed,
			options
		)
	);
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

/** What the upload form sends, to the preview and to the upload. `location` empty means none. */
export type ResultsUpload = Readonly<{
	file: File;
	gameTarget: GameTarget;
	winBy: WinBy;
	/** Null for no cap. */
	scoreCap: number | null;
	location: string;
}>;

type UploadPath = OpenPaths['/api/v1/organizer/events/{code}/results-files']['post'];
type UploadFields = UploadPath['requestBody']['content']['multipart/form-data'];

/** The multipart body. The file goes as a file: the generated type writes binary as a string. */
function toFormData(fields: UploadFields, file: File): FormData {
	const form = new FormData();
	form.set('file', file, file.name);
	if (fields.game_target !== undefined) form.set('game_target', String(fields.game_target));
	if (fields.win_by !== undefined) form.set('win_by', String(fields.win_by));
	// No cap is a field left out: a form has no null.
	if (fields.score_cap != null) form.set('score_cap', String(fields.score_cap));
	if (fields.location) form.set('location', fields.location);
	return form;
}

/** The form of both calls, so the preview and the upload can't send different fields. */
const uploadFields = (upload: ResultsUpload): UploadFields => ({
	// Replaced by the file itself in `toFormData`.
	file: upload.file.name,
	game_target: upload.gameTarget,
	win_by: upload.winBy,
	score_cap: upload.scoreCap,
	location: upload.location
});

/** The recent step both calls need: a code, or the password for an account with no two-factor. */
const uploadStep = (): ReauthMethod[] => (session.mfaEnrolled === false ? ['password'] : ['code']);

/**
 * What an upload of this file would do now. Nothing is recorded and the backend keeps nothing. The
 * file goes with the upload client, since it takes as long as the upload itself. Asks for the same
 * recent two-factor step and throws as `createResultsFile` does, except `UploadAccepted`.
 */
export async function previewResultsFile(
	event: string,
	upload: ResultsUpload,
	options: ApiOption = {}
): Promise<ResultsPreview> {
	const { api = appApi } = options;
	const only = uploadStep();
	const send = () =>
		unwrap(
			api.upload.POST('/api/v1/organizer/events/{code}/results-files/preview', {
				params: { path: { code: event } },
				body: uploadFields(upload),
				bodySerializer: (body) => toFormData(body, upload.file)
			})
		);
	return forThisAccount((changed) =>
		readOrRefresh(async () => toResultsPreview(await withReauth(send, { only })), changed, options)
	);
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
	const only = uploadStep();
	const send = async () => {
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
					body: uploadFields(upload),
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
	return forThisAccount((changed) =>
		readOrRefresh(async () => acceptedFile(await withReauth(send, { only })), changed, options)
	);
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

// An Event's uploads: every member sees each results file, its matches, and may void it whole
// (plan `uploaded-matches`, backend ADR 0154)

/** How many of an Event's uploads one page shows, the API's default. */
export const EVENT_UPLOADS_PAGE_SIZE = 20;

/**
 * One page of the files uploaded for an Event, newest first, whoever uploaded them. A 404 reads the
 * memberships again first, as a removed member gets one. Throws `AccountChanged` as the others do.
 */
export async function listEventUploads(
	event: string,
	offset: number,
	{ limit = EVENT_UPLOADS_PAGE_SIZE, ...options }: ApiOption & { limit?: number } = {}
): Promise<UploadPage> {
	const { api = appApi } = options;
	return forThisAccount((changed) =>
		readOrRefresh(
			async () =>
				toUploadPage(
					await unwrap(
						api.open.GET('/api/v1/organizer/events/{code}/results-files', {
							params: { path: { code: event }, query: { limit, offset } }
						})
					)
				),
			changed,
			options
		)
	);
}

/**
 * One of an Event's uploads, by its code, or null when the list doesn't have it. Only its uploader
 * may read a single file, so this pages the list, at most 10 pages of 100.
 */
export async function findEventUpload(
	event: string,
	code: string,
	options: ApiOption = {}
): Promise<UploadSummary | null> {
	const wanted = looseCode(code);
	return forThisAccount(async () => {
		for (let pages = 0; pages < LOOKUP_MAX_PAGES; pages++) {
			const offset = pages * LOOKUP_PAGE;
			const page = await listEventUploads(event, offset, { limit: LOOKUP_PAGE, ...options });
			const found = page.items.find((upload) => looseCode(upload.code) === wanted);
			if (found) return found;
			if (page.items.length === 0 || offset + page.items.length >= page.count) return null;
		}
		return null;
	});
}

/**
 * Every match an upload recorded, as it stands now, in the order of the file. A file has at most
 * 1000 rows, so 10 pages of 100 are all of them.
 */
export async function listUploadMatches(
	event: string,
	file: string,
	options: ApiOption = {}
): Promise<EventMatch[]> {
	const { api = appApi } = options;
	return forThisAccount((changed) =>
		readOrRefresh(
			async () => {
				const matches: EventMatch[] = [];
				for (let pages = 0; pages < LOOKUP_MAX_PAGES; pages++) {
					const query = { limit: LOOKUP_PAGE, offset: pages * LOOKUP_PAGE, results_file: file };
					const page = toEventMatchPage(
						await unwrap(
							api.open.GET('/api/v1/organizer/events/{code}/matches', {
								params: { path: { code: event }, query }
							})
						)
					);
					matches.push(...page.items);
					if (page.items.length === 0 || matches.length >= page.count) break;
				}
				return matches;
			},
			changed,
			options
		)
	);
}

/** How far the latest void of an upload is, by any member, or null when none voided it (404). */
export async function getUploadVoid(
	file: string,
	{ api = appApi }: ApiOption = {}
): Promise<UploadVoid | null> {
	return forThisAccount(async () => {
		try {
			return toUploadVoid(
				await unwrap(
					api.open.GET('/api/v1/organizer/results-files/{code}/void', {
						params: { path: { code: file } }
					})
				)
			);
		} catch (error) {
			if (isAppError(error) && error.status === 404) return null;
			throw error;
		}
	});
}

/**
 * `void_results_file`: starts the void of every match the upload recorded, and gives its state.
 * `reason` is kept for good. It needs a recent two-factor step, so it runs through `withReauth`.
 * Throws `ReauthCancelled` on Cancel, `AccountChanged` when another account signed in meanwhile, and
 * an `AppError` otherwise. A 404 reads the memberships again first.
 *
 * The void's state is read right before each send. After an unclear answer it is read again, and
 * another void than before means that this one started. `VoidNotSent` when a step before the send
 * failed with no clear answer, such as that read, so nothing started.
 */
export async function voidUpload(
	file: string,
	reason: string,
	options: ApiOption = {}
): Promise<UploadVoid> {
	const { api = appApi } = options;
	/** The void before a send that may have worked. Undefined while nothing can have started. */
	let before: string | null | undefined;
	const send = async () => {
		before = undefined;
		before = (await getUploadVoid(file, options))?.createdAt ?? null;
		try {
			return await unwrap(
				api.open.POST('/api/v1/organizer/results-files/{code}/void', {
					params: { path: { code: file } },
					body: { reason }
				})
			);
		} catch (error) {
			if (isAppError(error) && !isUnclear(error)) before = undefined;
			throw error;
		}
	};
	return forThisAccount((changed) =>
		readOrRefresh(
			async () => {
				try {
					return toUploadVoid(await withReauth(send, { only: stepUp() }));
				} catch (error) {
					if (changed() || !isAppError(error) || !isUnclear(error)) throw error;
					if (before === undefined) throw new VoidNotSent({ cause: error });
					const now = await getUploadVoid(file, options).catch(() => null);
					if (now && now.createdAt !== before) return now;
					throw error;
				}
			},
			changed,
			options
		)
	);
}

/** The void of an upload did not start, because a step before the send failed. */
export class VoidNotSent extends Error {
	constructor(options?: ErrorOptions) {
		super('The void was not sent.', options);
		this.name = 'VoidNotSent';
	}
}

/**
 * Keeps the member's own matches current after the void of an upload has finished: their copies of
 * its matches go, and the bell's list is read again. A void can end the hold on another match too.
 */
export function noteVoidedUpload(matches: readonly Match[]): void {
	for (const match of matches) {
		if (match.viewerSide !== null) matchCache.forget(match.code);
	}
	void needsYou.refresh();
}

/**
 * Drops the member's own copies of an upload's matches that have another status now, whatever
 * changed them and whenever. The bell's list is then read again.
 */
export function noteUploadMatches(matches: readonly Match[]): void {
	const old = matches.filter((match) => {
		if (match.viewerSide === null) return false;
		const copy = matchCache.get(match.code);
		return copy !== undefined && copy.status !== match.status;
	});
	for (const match of old) matchCache.forget(match.code);
	if (old.length > 0) void needsYou.refresh();
}
