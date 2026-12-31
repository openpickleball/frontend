/**
 * A club's own operations (`/api/v1/clubs`, backend ADR 0021): its page and a report of it, its
 * members (its ADR 0173), its matches (its ADR 0176), a new club, its profile, its admins and invites, and the organizers it allows. Each throws an `AppError` when it fails, and
 * an admin's call `AccountChanged` when another account signed in before the answer came back.
 *
 * Display only: the backend decides who may manage a club. For an admin's call, a 404 may mean that the account is no
 * admin any more, and a 409 `club_taken_down` that OPEN took the club down, so both read the account's clubs again
 * (`loadClubs`) before the call throws. A removal of an admin never does.
 */
import {
	AppError,
	CLUB_TAKEN_DOWN,
	api as appApi,
	isAppError,
	toAppError,
	unwrap,
	type ApiOption,
	type OpenComponents
} from '#lib/api/index.js';
import { toPlayed } from '#lib/domain/index.js';
import {
	dropClubsRead,
	loadClubs,
	session,
	takeClub,
	withReauth,
	type ClubProfile
} from '#lib/features/auth/index.js';
import {
	acceptOnce,
	forThisAccount,
	isUnclear,
	readOrRefresh,
	stepUp
} from '#lib/features/organizer/index.js';
import type { RowMatch } from '#lib/features/matches/index.js';
import { changeOwnPlayer, mySettingsSaves, noteOwnChange } from '#lib/features/players/index.js';

export type { ClubProfile };
/** The fields a change may send: only those that changed. */
export type ClubChanges = Partial<Pick<ClubProfile, 'name' | 'city' | 'region'>>;
export type ClubAdmin = OpenComponents['schemas']['ClubAdminOut'];
/** An organizer the club allows: its OPEN Code and since when. The backend gives no name. */
export type ClubOrganizer = OpenComponents['schemas']['ClubOrganizerGrantOut'];
/** A club as any signed-in player may read it. */
export type ClubPageData = OpenComponents['schemas']['ClubPageOut'];
export type ClubReportReason = OpenComponents['schemas']['ClubReportReason'];
export type ClubReport = OpenComponents['schemas']['ClubReportOut'];

/**
 * `get_club`: the club for its page, whoever asks. Null for a 404, which is an unknown code or a club
 * that OPEN took down (only its admins still get that one). The backend doesn't say which.
 */
export async function fetchClub(
	club: string,
	{ api = appApi }: ApiOption = {}
): Promise<ClubPageData | null> {
	try {
		return await unwrap(api.open.GET('/api/v1/clubs/{code}', { params: { path: { code: club } } }));
	} catch (error) {
		if (isAppError(error) && error.status === 404) return null;
		throw error;
	}
}

/**
 * `report_club`: one fixed reason, for OPEN Moderators. Throws an `AppError`: 409 while the account's
 * earlier report on the club is open, 404 when the club can't be reported, 429 past a few a day.
 */
export async function reportClub(
	club: string,
	reason: ClubReportReason,
	{ api = appApi }: ApiOption = {}
): Promise<ClubReport> {
	const params = { path: { code: club } };
	return unwrap(api.open.POST('/api/v1/clubs/{code}/reports', { params, body: { reason } }));
}

/** A club the player is in (`MyClubOut`). */
export type MyClub = OpenComponents['schemas']['MyClubOut'];
/** A player in a club's list of members: the name they show, and their OPEN Code. */
export type ClubMember = OpenComponents['schemas']['ClubMemberOut'];
/** One page of a club's members, and how many there are in all. */
export type ClubMembersPage = OpenComponents['schemas']['ClubMembersOut'];

let clubChanges = 0;

function noteClubChange(): void {
	clubChanges++;
	noteOwnChange();
}

/**
 * The account, and how many times it saved its settings here, without its changes of clubs. A club's
 * matches depend on the first and not on the second, so `listStamp`, which counts both, can't tell
 * whether they are old.
 */
export const settingsStamp = (): string => `${mySettingsSaves() - clubChanges} ${session.email}`;

/**
 * Send a change of the clubs the player is in. It counts as a change of their own, also when no clear
 * answer came, because it may have been made. A refusal changed nothing.
 */
async function changeOwnClubs<T>(send: () => Promise<T>): Promise<T> {
	try {
		const answer = await changeOwnPlayer(send);
		noteClubChange();
		return answer;
	} catch (error) {
		if (isUnclear(toAppError(error))) noteClubChange();
		throw error;
	}
}

/**
 * `join_club`. A repeat gets the same answer. Throws an `AppError`: 409 `club_limit` for one club too
 * many, 404 for a club that is gone or an account with no player. Like the two after it, it goes to
 * whoever the cookie signs in, so ask `stillSameAccount()` right before.
 */
export async function joinClub(club: string, { api = appApi }: ApiOption = {}): Promise<MyClub> {
	const params = { path: { code: club } };
	return changeOwnClubs(() => unwrap(api.open.PUT('/api/v1/clubs/{code}/membership', { params })));
}

/** `leave_club`. It also ends the home club, when this is it. A repeat gets the same answer. */
export async function leaveClub(club: string, { api = appApi }: ApiOption = {}): Promise<void> {
	const params = { path: { code: club } };
	await changeOwnClubs(() =>
		unwrap(api.open.DELETE('/api/v1/clubs/{code}/membership', { params }))
	);
}

/** `list_my_memberships`: the clubs the player is in, the home club first. */
export async function myMemberships({ api = appApi }: ApiOption = {}): Promise<MyClub[]> {
	return unwrap(api.open.GET('/api/v1/me/clubs'));
}

/**
 * Set the home club, or remove it with null, and give the one the backend now has. It sends
 * `home_club` and nothing else. Setting one joins it, so the limit of clubs can refuse it (a 422).
 */
export async function setHomeClub(
	club: string | null,
	{ api = appApi }: ApiOption = {}
): Promise<{ code: string; name: string } | null> {
	const player = await changeOwnClubs(() =>
		unwrap(api.open.PATCH('/api/v1/me/player', { body: { home_club: club } }))
	);
	return player.home_club;
}

/**
 * `list_club_members`: a page of the players who show their clubs and are in player search, by name.
 * `q` finds the start of a word of the name. Throws an `AppError`: a 429 past 30 a minute or 300 a day,
 * which the clubs' rankings (`listClubRankings`) and matches (`clubMatches`) count toward too.
 */
export async function clubMembers(
	club: string,
	{ q, offset }: { q?: string; offset?: number } = {},
	{ api = appApi, signal }: ApiOption & { signal?: AbortSignal } = {}
): Promise<ClubMembersPage> {
	const params = { path: { code: club }, query: { q, offset } };
	return unwrap(api.open.GET('/api/v1/clubs/{code}/members', { params, signal }));
}

/** One page of the matches played at a club, and how many there are in all. */
export type ClubMatchesPage = { items: RowMatch[]; count: number };

/**
 * `list_club_matches` (backend ADRs 0176 and 0177): one page of the confirmed matches played at a club,
 * newest first, the same for every viewer. The answer never says that a match was left out. The backend
 * decides how many come at once.
 */
export async function clubMatches(
	club: string,
	offset: number,
	{ api = appApi, signal }: ApiOption & { signal?: AbortSignal } = {}
): Promise<ClubMatchesPage> {
	const params = { path: { code: club }, query: offset > 0 ? { offset } : {} };
	const page = await unwrap(api.open.GET('/api/v1/clubs/{code}/matches', { params, signal }));
	const items = page.items.map((dto) => ({ ...toPlayed(dto), eventName: dto.event_name }));
	return { items, count: page.count };
}

/**
 * After which refusal the clubs are read again: a 404, and a 409 for a club that OPEN took down, so
 * the club's admin page says so. No other conflict says anything about them.
 */
export const readAgain = {
	statusFor: (error: unknown) => (isAppError(error) && error.code === CLUB_TAKEN_DOWN ? 409 : 404),
	refresh: loadClubs
};

/**
 * A new club of the account: the app has it from now on, with the others. When the read of the others
 * fails, the list has only this one, and `session.clubsFailed` says that there may be more. Another
 * account can sign in during that read (`changed`), and gets nothing of it.
 */
async function learnClub(
	club: ClubProfile,
	changed: () => boolean,
	options: ApiOption
): Promise<void> {
	if (session.clubs === null || session.clubsFailed) await loadClubs(options);
	if (!changed() && !session.isAdminOfClub(club.club)) takeClub(club);
}

/** What the clubs read after a create with no clear answer found: a new club, none, or it failed. */
export type CreateFound = 'new' | 'none' | 'unread';

/** A create with no clear answer, so the club may exist. `found` says what the clubs say about it. */
export class UnclearCreate extends AppError {
	constructor(
		error: AppError,
		readonly found: CreateFound
	) {
		super(error);
	}
}

/**
 * `create_club`: the account becomes its only admin. The backend decides who may create one (a
 * verified email, and a limit per account). It needs no two-factor. With no clear answer it reads
 * the clubs again, because the club may have been created, and throws an `UnclearCreate`. `known` is
 * the clubs from before the first try that may have worked, null when they were unknown.
 */
export async function createClub(
	profile: Required<ClubChanges>,
	{ known = session.clubs, ...options }: ApiOption & { known?: ClubProfile[] | null } = {}
): Promise<ClubProfile> {
	const { api = appApi } = options;
	return forThisAccount(async (changed) => {
		let made: ClubProfile;
		try {
			made = await unwrap(api.open.POST('/api/v1/clubs', { body: profile }));
		} catch (error) {
			if (changed() || !isAppError(error) || !isUnclear(error)) throw error;
			const now = await loadClubs(options);
			if (now === null) throw new UnclearCreate(error, 'unread');
			// With the clubs from before unknown, any club may be the new one.
			const isNew = now.some((c) => !known?.some((k) => k.club === c.club));
			throw new UnclearCreate(error, isNew ? 'new' : 'none');
		}
		if (!changed()) await learnClub(made, changed, options);
		return made;
	});
}

/**
 * `update_club`. It needs two-factor, but no recent step. With no clear answer the change may have
 * been made, so it reads the clubs again before it throws. The answer's picture can be older than a
 * change of the picture that landed meanwhile, so then the one the app has stays.
 */
export async function updateClub(
	club: string,
	changes: ClubChanges,
	options: ApiOption = {}
): Promise<void> {
	const { api = appApi } = options;
	return forThisAccount((changed) =>
		readOrRefresh(
			async () => {
				const params = { path: { code: club } };
				const before = session.clubFor(club)?.picture;
				try {
					const updated = await unwrap(
						api.open.PATCH('/api/v1/clubs/{code}', { params, body: changes })
					);
					if (changed()) return;
					const now = session.clubFor(club);
					// A picture's address changes with the picture.
					const newer = now && now.picture?.large !== before?.large;
					takeClub(newer ? { ...updated, picture: now.picture } : updated);
				} catch (error) {
					if (!changed() && isAppError(error) && isUnclear(error)) await loadClubs(options);
					throw error;
				}
			},
			changed,
			options,
			readAgain
		)
	);
}

/** The account's clubs as they are now, without changing the ones the app shows. */
export async function readClubs({ api = appApi }: ApiOption = {}): Promise<ClubProfile[]> {
	return forThisAccount(() => unwrap(api.open.GET('/api/v1/clubs')));
}

/** A call only an admin with two-factor may make, such as a read of one of the club's lists. */
const asAdmin = <T>(read: () => Promise<T>, options: ApiOption): Promise<T> =>
	forThisAccount((changed) => readOrRefresh(read, changed, options, readAgain));

/** A change that needs a recent two-factor step. Throws `ReauthCancelled` on Cancel. */
const changeAsAdmin = <T>(send: () => Promise<T>, options: ApiOption): Promise<T> =>
	asAdmin(() => withReauth(send, { only: stepUp() }), options);

export async function listClubAdmins(club: string, options: ApiOption = {}): Promise<ClubAdmin[]> {
	const { api = appApi } = options;
	const params = { path: { code: club } };
	return asAdmin(() => unwrap(api.open.GET('/api/v1/clubs/{code}/admins', { params })), options);
}

/**
 * `invite_club_admin`. The backend answers the same for every address, so this gives nothing back:
 * nothing may say whether the address has an account, is an admin or was invited before.
 */
export async function inviteClubAdmin(
	club: string,
	email: string,
	options: ApiOption = {}
): Promise<void> {
	const { api = appApi } = options;
	const params = { path: { code: club } };
	await changeAsAdmin(
		() => unwrap(api.open.POST('/api/v1/clubs/{code}/invites', { params, body: { email } })),
		options
	);
}

/**
 * `remove_club_admin`. It never reads the clubs, not even after you removed yourself, and drops a
 * read that is out: the page would show as not found before the caller could leave it. A 404 can mean
 * that the admin is gone or that the account may not remove one: read the list to tell.
 */
export async function removeClubAdmin(
	club: string,
	player: string,
	{ api = appApi }: ApiOption = {}
): Promise<void> {
	const params = { path: { code: club, player } };
	await forThisAccount(() =>
		withReauth(
			() => {
				// A code that was just confirmed started such a read. It can see the removal first.
				dropClubsRead();
				return unwrap(api.open.DELETE('/api/v1/clubs/{code}/admins/{player}', { params }));
			},
			{ only: stepUp() }
		)
	);
}

/** `accept_club_invite`, as `acceptOnce` says: gives the club. It needs no two-factor. */
export async function acceptClubInvite(
	key: string,
	known: readonly string[],
	options: ApiOption & { retry?: boolean } = {}
): Promise<ClubProfile> {
	const { api = appApi } = options;
	return acceptOnce(
		{
			send: () => unwrap(api.open.POST('/api/v1/clubs/invites/accept', { body: { key } })),
			alreadyCode: 'already_admin',
			readAll: () => readClubs({ api }),
			codeOf: (club) => club.club,
			learn: (club, changed) => learnClub(club, changed, { api }),
			refresh: loadClubs
		},
		known,
		options
	);
}

export async function listClubOrganizers(
	club: string,
	options: ApiOption = {}
): Promise<ClubOrganizer[]> {
	const { api = appApi } = options;
	const params = { path: { code: club } };
	return asAdmin(
		() => unwrap(api.open.GET('/api/v1/clubs/{code}/organizer-grants', { params })),
		options
	);
}

/**
 * `grant_club_organizer`: the organizer may use the club's name at once. Gives its row. An unknown
 * code is a 404, the same as a club the account is no admin of any more: the clubs, read again
 * before this throws, tell which.
 */
export async function allowOrganizer(
	club: string,
	organizer: string,
	options: ApiOption = {}
): Promise<ClubOrganizer> {
	const { api = appApi } = options;
	const params = { path: { code: club } };
	return changeAsAdmin(
		() =>
			unwrap(
				api.open.POST('/api/v1/clubs/{code}/organizer-grants', { params, body: { organizer } })
			),
		options
	);
}

/** `remove_club_organizer_grant`. After a 404, read the list to tell if it was gone already. */
export async function stopOrganizer(
	club: string,
	organizer: string,
	options: ApiOption = {}
): Promise<void> {
	const { api = appApi } = options;
	const params = { path: { code: club, organizer } };
	await changeAsAdmin(
		() => unwrap(api.open.DELETE('/api/v1/clubs/{code}/organizer-grants/{organizer}', { params })),
		options
	);
}
