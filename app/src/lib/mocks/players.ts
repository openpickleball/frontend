import type { components } from '../api/generated/open';
import { buildCode } from '../domain/codes';
import { clubVisibility, homeClubIssues, homeClubOf, setHomeClub } from './clubs';
import { counterCode } from './codes';
import { now } from './clock';
import { PERCENTILES, PLAYERS, STATS, type RatingsByFormat, type StatsByFormat } from './fixtures';
import {
	AGE_REFUSAL,
	ageGroup,
	clubSettingIssues,
	displayNameFor,
	emailNullIssues,
	isFutureMonth,
	isMinor,
	isNameFormatLocked,
	isOldEnough,
	missingIssues,
	nameFormatIssues,
	parseEstimate,
	privacyNullIssues,
	profileIssues,
	shownAge,
	signupNameIssues,
	widenBefore18Issues,
	type NameFormat,
	type PlayerCreateIn,
	type PlayerUpdateIn,
	type ProfileValues
} from './player-rules';
import { pictureOut, pictureShownTo, pictureUploadAllowed } from './pictures';
import type {
	CreatePlayerResult,
	FieldIssue,
	MockAccount,
	MockPlayer,
	MockStore,
	SignupDetails,
	StoredSignupDetails
} from './store';

type Schemas = components['schemas'];
type MyPlayerOut = Schemas['MyPlayerOut'];
type PlayerProfileOut = Schemas['PlayerProfileOut'];
type PrivacyOut = Schemas['PrivacyOut'];
type PlayerRatingsOut = Schemas['PlayerRatingsOut'];
type PlayerRatingLookupOut = Schemas['PlayerRatingLookupOut'];
type PlayerStatsOut = Schemas['PlayerStatsOut'];

/**
 * The own player and the public profile of the mock (backend `apps/players/api.py`, #124):
 * `me/player`, the sign-up details waiting for it (backend ADR 0094), the profile a viewer
 * sees, and the ratings and stats a viewer sees. They take the shared store and read and write
 * through `store.state`, so a reset reaches them. The same-named methods on the store delegate
 * here, so no handler, test or e2e helper changed. The ratings and stats are fixture data, so
 * nothing is computed (hard rule 2). The handlers are in `handlers/open.ts`.
 */

/** The backend's default `OPEN_PUBLIC_PROFILE_URL`: `profile_url` is this and the code. */
const PUBLIC_PROFILE_URL = 'https://openpb.org/players/';

/** The create body's fields that replace stored details (backend `_PROFILE_FIELDS`). */
const PROFILE_FIELDS = [
	'first_name',
	'last_name',
	'birth_year',
	'birth_month',
	'gender_division',
	'city',
	'region',
	'estimated_rating'
] as const;

/**
 * `create_player`: every setting signed_in for an adult, private for a player aged 13 to 17.
 * The full name only when the name format is not locked (`isNameFormatLocked`), else "First L.".
 */
function startingPrivacy(minor: boolean, nameLocked: boolean): PrivacyOut {
	const visibility = minor ? 'private' : 'signed_in';
	return {
		name_format: nameLocked ? 'first_last_initial' : 'full',
		city_region_visibility: visibility,
		stats_visibility: visibility,
		home_club_visibility: visibility,
		club_visibility: visibility,
		gender_division_visibility: visibility,
		age_group_visibility: visibility,
		search_visibility: visibility,
		ranking_visibility: visibility,
		area_ranking_visibility: visibility,
		picture_visibility: visibility
	};
}

/**
 * What the backend does to a rating's `matches_played` and `last_played` (ADR 0073): the player
 * sees both on every format, and another viewer only on singles and doubles. On a doubles
 * category (mixed, men's, women's) both are null for them.
 */
function hideDoublesCategoryStats(ratings: RatingsByFormat, own: boolean): RatingsByFormat {
	if (own) return ratings;
	for (const format of ['mixed_doubles', 'doubles_men', 'doubles_women'] as const) {
		const rating = ratings[format];
		if (rating) {
			rating.matches_played = null;
			rating.last_played = null;
		}
	}
	return ratings;
}

/**
 * Remove the details kept for an account: its stored row and the session hold bound to it
 * (backend `_take_hold`). A hold bound to another account, or to none, stays.
 */
function dropSignupDetails(store: MockStore, account: MockAccount): void {
	delete account.signupDetails;
	if (store.state.signupHold?.email === account.email) store.state.signupHold = null;
}

/** The player's own estimate of their rating, and when they gave it. */
type Estimate = { value: string; givenAt: string };

/** The estimate in kept details, given when they were, or null for none. */
function estimateOf(details: SignupDetails & { createdAt?: string }): Estimate | null {
	if (!details.estimatedRating) return null;
	return { value: details.estimatedRating, givenAt: details.createdAt ?? isoNow() };
}

const isoNow = (): string => new Date(now() * 1000).toISOString();

/**
 * `create_player` from checked names and values: the age first, then the name issues, then
 * the model's checks. The new player is added on success. `age` says the age was refused.
 */
function makePlayer(
	store: MockStore,
	email: string,
	first: string,
	last: string,
	values: ProfileValues,
	nameIssues: FieldIssue[] = [],
	estimate: Estimate | null = null
): { ok: true; player: MockPlayer } | { ok: false; age: boolean; issues: FieldIssue[] } {
	const year = values.birth_year as number;
	const month = values.birth_month as number;
	// Django's full_clean runs the age rule even when a field fails, and the view checks
	// the age refusal before it reports field errors. A month out of range has no age.
	const datable = month >= 1 && month <= 12;
	if (datable && (isFutureMonth(year, month) || !isOldEnough(year, month))) {
		return { ok: false, age: true, issues: [AGE_REFUSAL] };
	}
	if (nameIssues.length > 0) return { ok: false, age: false, issues: nameIssues };
	const minor = datable && isMinor(year, month);
	const privacy = startingPrivacy(minor, isNameFormatLocked(year, month));
	// `create_player` builds the display name from the names.
	values.display_name = displayNameFor(first, last, privacy.name_format);
	const { issues, clean } = profileIssues(values);
	if (issues.length > 0) return { ok: false, age: false, issues };
	const player: MockPlayer = {
		code: buildCode('player', counterCode(store.nextCounter(), 7, 'NEW')),
		displayName: clean.display_name as string,
		accountEmail: email,
		firstName: first,
		lastName: last,
		birthYear: year,
		birthMonth: month,
		genderDivision: clean.gender_division as string,
		city: clean.city ?? '',
		region: clean.region ?? '',
		privacy,
		...(estimate
			? { estimatedRating: estimate.value, estimatedRatingGivenAt: estimate.givenAt }
			: {})
	};
	store.state.players.push(player);
	return { ok: true, player };
}

/** Without the email or stamp, as the API shows them. */
function detailsOf(stored: StoredSignupDetails): SignupDetails {
	return {
		birthYear: stored.birthYear,
		birthMonth: stored.birthMonth,
		genderDivision: stored.genderDivision,
		firstName: stored.firstName,
		lastName: stored.lastName,
		city: stored.city,
		region: stored.region,
		...(stored.estimatedRating ? { estimatedRating: stored.estimatedRating } : {})
	};
}

function homeClubOut(store: MockStore, player: MockPlayer): Schemas['HomeClubOut'] | null {
	const club = homeClubOf(store, player);
	return club && { code: club.code, name: club.name };
}

export function myPlayerOut(store: MockStore, player: MockPlayer): MyPlayerOut {
	return {
		code: player.code,
		display_name: player.displayName,
		first_name: player.firstName,
		last_name: player.lastName,
		// The API sends whole numbers, so a removed birth date is 0 here.
		birth_year: player.birthYear ?? 0,
		birth_month: player.birthMonth ?? 0,
		gender_division: player.genderDivision,
		city: player.city,
		region: player.region,
		estimated_rating: player.estimatedRating ?? null,
		estimated_rating_given_at: player.estimatedRatingGivenAt ?? null,
		// One setting with two names, always with the same value.
		privacy: {
			...player.privacy,
			club_visibility: clubVisibility(player),
			home_club_visibility: clubVisibility(player)
		},
		name_format_locked: isNameFormatLocked(player.birthYear, player.birthMonth),
		home_club: homeClubOut(store, player),
		recorded_match_emails: player.recordedMatchEmails ?? true,
		rating_change_emails: player.ratingChangeEmails ?? true,
		// The player always sees their own picture.
		picture: pictureOut(player),
		picture_upload_allowed: pictureUploadAllowed(player)
	};
}

/** The details stored for the account, or null. */
export function storedSignupDetails(store: MockStore, email: string): SignupDetails | null {
	const stored = store.accountByEmail(email)?.signupDetails;
	return stored ? detailsOf(stored) : null;
}

/** Store details for an account under its current password, as sign-up does. */
export function storeSignupDetails(store: MockStore, email: string, details: SignupDetails): void {
	const account = store.accountByEmail(email);
	if (!account) return;
	account.passwordStamp ??= store.nextCounter();
	account.signupDetails = {
		...details,
		passwordStamp: account.passwordStamp,
		createdAt: isoNow()
	};
}

/**
 * `get_my_signup_details`: the stored details of an account whose login address is
 * verified, else null (one 404 for both).
 */
export function waitingSignupDetails(store: MockStore, email: string): SignupDetails | null {
	const account = store.accountByEmail(email);
	if (!account?.verified || !account.signupDetails) return null;
	return detailsOf(account.signupDetails);
}

/**
 * `create_player_from_hold`, when the login address is verified: the player from the
 * stored details, only while the sign-up password stands. An account with a player loses
 * its row instead. A refused create keeps the row and never fails the verification.
 */
export function createPlayerFromSignup(store: MockStore, account: MockAccount): void {
	const stored = account.signupDetails;
	if (!account.verified || !stored) return;
	if (store.playerOfAccount(account.email)) {
		delete account.signupDetails;
		return;
	}
	if (account.passwordStamp === undefined || account.passwordStamp !== stored.passwordStamp) {
		return;
	}
	const made = makePlayer(
		store,
		account.email,
		stored.firstName,
		stored.lastName,
		{
			birth_year: stored.birthYear,
			birth_month: stored.birthMonth,
			gender_division: stored.genderDivision,
			city: stored.city,
			region: stored.region
		},
		[],
		estimateOf(stored)
	);
	if (made.ok) dropSignupDetails(store, account);
}

/**
 * `create_my_player` after the body passed the schema: 403 for an unverified email, 200
 * with the player an account has (which drops its details), the session's age refusal.
 * Then the stored details when the body sends no profile field, or the body when it does;
 * without stored details, the session's hold for this account, then the body with its
 * missing details. Then the age, then the model's other checks. An under-13 or future age
 * refuses the session, as sign-up does, whatever else is wrong. A 201 drops the details;
 * any other failure keeps them, so the create can be tried again.
 */
export function createMyPlayer(
	store: MockStore,
	email: string,
	body: PlayerCreateIn
): CreatePlayerResult {
	const account = store.accountByEmail(email);
	if (!account?.verified) return { ok: false, kind: 'unverified' };
	const existing = store.playerOfAccount(email);
	if (existing) {
		dropSignupDetails(store, account);
		return { ok: true, player: existing, created: false };
	}
	if (store.state.signupRefused) {
		store.refuseSignup();
		return { ok: false, kind: 'validation', issues: [AGE_REFUSAL] };
	}
	const stored = account.signupDetails;
	const parsed = parseEstimate(body.estimated_rating);
	const sent = 'value' in parsed ? parsed.value : null;
	// An empty estimate counts as not sent.
	const profile = { ...body, estimated_rating: sent };
	const sendsProfile = PROFILE_FIELDS.some((field) => profile[field] != null);
	const session = store.state.signupHold?.email === email ? store.state.signupHold : null;
	const held = sendsProfile && stored ? null : (stored ?? session);
	let first: string;
	let last: string;
	let nameIssues: FieldIssue[] = [];
	let values: ProfileValues;
	let estimate: Estimate | null;
	if (held) {
		estimate = estimateOf(held);
		[first, last] = [held.firstName, held.lastName];
		values = {
			birth_year: held.birthYear,
			birth_month: held.birthMonth,
			gender_division: held.genderDivision,
			city: held.city,
			region: held.region
		};
	} else {
		const missing = missingIssues(body);
		if (missing.length > 0) return { ok: false, kind: 'validation', issues: missing };
		// `PlayerNamesForm`: signup's checks on the body's names.
		const names = signupNameIssues(body);
		[first, last] = [names.first, names.last];
		nameIssues = names.issues.map(({ param, code, message }) => ({
			field: `body.${param}`,
			code,
			message
		}));
		estimate = sent === null ? null : { value: sent, givenAt: isoNow() };
		values = {
			birth_year: body.birth_year as number,
			birth_month: body.birth_month as number,
			gender_division: body.gender_division,
			city: body.city,
			region: body.region
		};
	}
	const made = makePlayer(store, email, first, last, values, nameIssues, estimate);
	if (!made.ok) {
		if (made.age) {
			store.refuseSignup();
			return { ok: false, kind: 'validation', issues: [AGE_REFUSAL] };
		}
		return { ok: false, kind: 'validation', issues: made.issues };
	}
	dropSignupDetails(store, account);
	return { ok: true, player: made.player, created: true };
}

/** The privacy changes with only the new name of the Clubs setting, and the name that was sent. */
function oneClubSetting(sent: PlayerUpdateIn['privacy']): {
	privacy: PlayerUpdateIn['privacy'];
	clubName: string;
} {
	if (!sent || !('home_club_visibility' in sent) || 'club_visibility' in sent) {
		return { privacy: sent, clubName: 'club_visibility' };
	}
	const { home_club_visibility: value, ...rest } = sent;
	return { privacy: { ...rest, club_visibility: value }, clubName: 'home_club_visibility' };
}

/** `_privacy_error`: a refusal of the Clubs setting names it as the caller did. */
const namedAsSent = (found: FieldIssue, clubName: string): FieldIssue =>
	found.field === 'body.privacy.club_visibility'
		? { ...found, field: `body.privacy.${clubName}` }
		: found;

/**
 * `update_my_player` after the body passed the schema: only the fields sent change, and a refused
 * profile or privacy change changes nothing. Returns the issues in the backend's order: two values
 * for the Clubs setting, an unknown home club, the limit of clubs, the profile, then the privacy.
 */
export function updateMyPlayer(
	store: MockStore,
	player: MockPlayer,
	body: PlayerUpdateIn
): FieldIssue[] {
	const {
		privacy: sentPrivacy,
		home_club: homeClub,
		recorded_match_emails: recordedMatchEmails,
		rating_change_emails: ratingChangeEmails,
		estimated_rating: estimate,
		...profile
	} = body;
	const twoValues = clubSettingIssues(sentPrivacy);
	if (twoValues.length > 0) return twoValues;
	const clubIssues = homeClubIssues(store, homeClub);
	if (clubIssues.length === 0) clubIssues.push(...setHomeClub(store, player, homeClub, false));
	if (clubIssues.length > 0) return clubIssues;
	const { privacy, clubName } = oneClubSetting(sentPrivacy);
	const { issues, clean } = profileIssues(profile);
	issues.push(...emailNullIssues(body));
	if (issues.length > 0) return issues;
	const formatIssues = nameFormatIssues(
		player.privacy.name_format,
		isNameFormatLocked(player.birthYear, player.birthMonth),
		privacy
	);
	if (formatIssues.length > 0) return formatIssues;
	const widenIssues = widenBefore18Issues(
		{ ...player.privacy, club_visibility: clubVisibility(player) },
		isNameFormatLocked(player.birthYear, player.birthMonth),
		privacy
	).map((found) => namedAsSent(found, clubName));
	if (widenIssues.length > 0) return widenIssues;
	const privacyIssues = privacyNullIssues(privacy).map((found) => namedAsSent(found, clubName));
	if (privacyIssues.length > 0) return privacyIssues;
	if (clean.city != null) player.city = clean.city;
	if (clean.region != null) player.region = clean.region;
	if (recordedMatchEmails != null) player.recordedMatchEmails = recordedMatchEmails;
	if (ratingChangeEmails != null) player.ratingChangeEmails = ratingChangeEmails;
	// The schema lets only null through, which removes the estimate with its time.
	if (estimate === null) {
		player.estimatedRating = null;
		player.estimatedRatingGivenAt = null;
	}
	setHomeClub(store, player, homeClub, true);
	if (privacy) Object.assign(player.privacy, privacy);
	if (privacy?.club_visibility) player.privacy.home_club_visibility = privacy.club_visibility;
	// `_rebuild_display_name`: a player with no stored names keeps the display name.
	if (privacy?.name_format && player.firstName && player.lastName) {
		player.displayName = displayNameFor(
			player.firstName,
			player.lastName,
			player.privacy.name_format as NameFormat
		);
	}
	return [];
}

/**
 * `get_player`: a player as the signed-in viewer sees them, or undefined when hidden
 * (inactive account). Like `PlayerPrivacy.visible_to`, the city and region go to the
 * owner, or to another active viewer when the setting is `signed_in`. Empty ones are
 * null, so the answer never tells hidden from empty.
 */
export function publicProfile(
	store: MockStore,
	code: string,
	viewerEmail: string
): PlayerProfileOut | undefined {
	const player = store.playerByCode(code);
	if (!player || !isListed(store, player)) return undefined;
	const viewer = store.accountByEmail(viewerEmail);
	const { birthYear, birthMonth } = player;
	const visible = (
		setting: 'city_region_visibility' | 'gender_division_visibility' | 'age_group_visibility'
	) =>
		viewer?.active === true &&
		(viewer.email === player.accountEmail || player.privacy[setting] === 'signed_in');
	const own = viewer?.email === player.accountEmail;
	const clubsShown = viewer?.active === true && (own || clubVisibility(player) === 'signed_in');
	const shown = visible('city_region_visibility');
	const ageShown = birthYear !== null && birthMonth !== null && visible('age_group_visibility');
	return {
		code: player.code,
		display_name: player.displayName,
		city: shown ? player.city || null : null,
		region: shown ? player.region || null : null,
		home_club: clubsShown ? homeClubOut(store, player) : null,
		// The age and the age group share one setting (ADR 0132). The app never shows the group.
		gender_division: visible('gender_division_visibility') ? player.genderDivision : null,
		age: ageShown ? shownAge(birthYear, birthMonth) : null,
		age_group: ageShown ? ageGroup(birthYear, birthMonth) : null,
		picture: pictureShownTo(player, viewer, store.accountByEmail) ? pictureOut(player) : null
	};
}

/** Whether the public may see this player at all: the account must be active. */
export function isListed(store: MockStore, player: MockPlayer): boolean {
	const account = player.accountEmail ? store.accountByEmail(player.accountEmail) : undefined;
	return account?.active ?? false;
}

/**
 * `get_player_ratings`: a player's current ratings as the viewer sees them, or undefined
 * (a 404) for an unknown or inactive player. Every signed-in viewer sees them (backend ADR
 * 0097), but another viewer gets the doubles categories only while the gender division is
 * shown to them (`_shown_formats`).
 */
export function ratingsFor(
	store: MockStore,
	code: string,
	viewerEmail: string
): PlayerRatingsOut | undefined {
	const player = store.playerByCode(code);
	if (!player || !isListed(store, player)) return undefined;
	const own = player.accountEmail === viewerEmail;
	const all = structuredClone(store.state.ratings[code] ?? {});
	const ratings = showsCategories(store, player, viewerEmail)
		? all
		: { singles: all.singles, doubles: all.doubles };
	for (const format of Object.keys(ratings) as (keyof RatingsByFormat)[]) {
		if (!ratings[format]) delete ratings[format];
	}
	return {
		code: player.code,
		profile_url: `${PUBLIC_PROFILE_URL}${player.code}`,
		demonstration: true,
		ratings: hideDoublesCategoryStats(ratings, own)
	};
}

/**
 * `get_player_ratings` as the rating lookup sends it: `ratingsFor` plus each rating's
 * percentile. The mock never works one out: it sends the fixed `PERCENTILES` number, the same to
 * every viewer, and only where the backend could send one (an established rating that is not
 * provisional, of a player in rankings). Every other percentile is null.
 */
export function ratingLookupFor(
	store: MockStore,
	code: string,
	viewerEmail: string
): PlayerRatingLookupOut | undefined {
	const out = ratingsFor(store, code, viewerEmail);
	if (!out) return undefined;
	const player = store.playerByCode(code);
	const key = PLAYERS.find((p) => p.code === player?.code)?.key;
	const fixed: Partial<Record<string, number>> = (key && PERCENTILES[key]) || {};
	const ranked = player?.privacy.ranking_visibility === 'signed_in';
	const ratings: PlayerRatingLookupOut['ratings'] = {};
	for (const [format, rating] of Object.entries(out.ratings)) {
		const sent = ranked && rating.established && !rating.provisional ? fixed[format] : undefined;
		ratings[format] = { ...rating, percentile: sent ?? null };
	}
	return { ...out, ratings };
}

/**
 * `_shown_formats`: whether the viewer may see a player's ratings in the doubles
 * categories (mixed, men's and women's), which name the gender division (backend ADR
 * 0097). The player always does, anyone else only while the division is shown to them.
 */
export function showsCategories(
	store: MockStore,
	player: MockPlayer,
	viewerEmail: string
): boolean {
	if (player.accountEmail === viewerEmail) return true;
	return (
		store.accountByEmail(viewerEmail)?.active === true &&
		player.privacy.gender_division_visibility === 'signed_in'
	);
}

/**
 * `get_player_stats`: a player's stats as the viewer sees them, or undefined (a 404) for an
 * unknown or inactive player, and for another viewer when `stats_visibility` is private.
 * The player always sees their own, in every format. Anyone else gets singles and overall
 * doubles only. The partner and opponent means need no other setting (backend ADR 0097).
 * The stats are fixed fixture data: recording a match here changes nothing.
 */
export function statsFor(
	store: MockStore,
	code: string,
	viewerEmail: string
): PlayerStatsOut | undefined {
	const player = store.playerByCode(code);
	if (!player || !isListed(store, player)) return undefined;
	const own = player.accountEmail === viewerEmail;
	if (!own && player.privacy.stats_visibility !== 'signed_in') return undefined;
	const key = PLAYERS.find((p) => p.code === code)?.key;
	const all: StatsByFormat = structuredClone((key && STATS[key]) || {});
	if (own) return { code: player.code, demonstration: true, stats: all };
	const shown: StatsByFormat = {};
	for (const format of ['singles', 'doubles'] as const) {
		const entry = all[format];
		if (entry) shown[format] = entry;
	}
	return { code: player.code, demonstration: true, stats: shown };
}

/** The player that belongs to the signed-in account. */
export function currentPlayer(store: MockStore): MockPlayer | undefined {
	const account = store.currentAccount();
	return account ? store.playerOfAccount(account.email) : undefined;
}
