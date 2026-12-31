import {
	api as appApi,
	isAppError,
	toAppError,
	unwrap,
	type ApiOption,
	type OpenComponents
} from '#lib/api/index.js';
import { parsePlayerCode } from '#lib/domain/index.js';
import { changeOwnPlayer, readOwnPlayer, type OwnReadOptions } from './own-player-read.js';
import { HISTORY_PAGE_SIZE, toPlayerRatings, toRatingHistoryPage } from './ratings.js';
import { toHeadToHead, toPartnerStats } from './partner-stats.js';
import { toPlayerStats } from './stats.js';
import type {
	Activity,
	DivisionFormat,
	EmailChoices,
	EmailKey,
	HeadToHead,
	MyPlayer,
	MyProfile,
	MySettings,
	MySettingsChange,
	PartnerStats,
	Picture,
	PictureReportReason,
	PlaceChange,
	PlayerProfile,
	PlayerRatings,
	PlayerStats,
	PrivacyKey,
	RatingHistoryPage,
	RecapCounts,
	SeasonRecap,
	SignupDetails,
	StoredRating,
	YearRating
} from './types.js';

type MyPlayerOut = OpenComponents['schemas']['MyPlayerOut'];
type SignupDetailsOut = OpenComponents['schemas']['SignupDetailsOut'];
type PlayerProfileOut = OpenComponents['schemas']['PlayerProfileOut'];
type FieldError = OpenComponents['schemas']['FieldError'];
export type PlayerCreateIn = OpenComponents['schemas']['PlayerCreateIn'];
/**
 * Without the player's own estimate: a null deletes it for good, so only `removeMyEstimate` sends
 * it, and any other save that names it does not compile.
 */
type PlayerUpdateIn = Omit<OpenComponents['schemas']['PlayerUpdateIn'], 'estimated_rating'>;
type PrivacyIn = OpenComponents['schemas']['PrivacyIn'];
type PlayerPictureOut = OpenComponents['schemas']['PlayerPictureOut'];

/** The picture as sent, or null. Only the two URLs: nothing else the backend may add. */
function toPicture(dto: PlayerPictureOut | null): Picture | null {
	return dto ? { small: dto.small, large: dto.large } : null;
}

function isMissing(error: unknown): boolean {
	return isAppError(error) && (error.status === 404 || error.status === 405);
}

/**
 * The backend's `UNDER_MINIMUM_AGE_MESSAGE` (`apps/players/models.py`): the one message of the age
 * refusal, the only thing that tells it from another birth month error. If the backend changes
 * it, the refusal shows as a field error under Month instead.
 */
export const AGE_REFUSAL_MESSAGE = "This birth year and month can't be used.";

/** A player code the backend sent that does not parse is a server fault. */
function toMyPlayer(dto: MyPlayerOut): MyPlayer {
	const code = parsePlayerCode(dto.code);
	if (!code.ok) throw toAppError(new Error(`me/player sent a code that does not parse`));
	return {
		code: code.value,
		displayName: dto.display_name,
		firstName: dto.first_name,
		division: divisionFormat(dto.gender_division),
		city: dto.city,
		region: dto.region,
		picture: toPicture(dto.picture),
		birthYear: dto.birth_year,
		birthMonth: dto.birth_month
	};
}

/** `womens` or `mens` from the player's details as the format it rates, else null. */
export function divisionFormat(division: string): DivisionFormat | null {
	if (division === 'womens') return 'doubles_women';
	if (division === 'mens') return 'doubles_men';
	return null;
}

/**
 * The signed-in account's own player. `'none'` when the account has no player yet (a 404).
 * Throws an `AppError` for anything else, including a 401 when nobody is signed in. Every read of
 * `GET me/player` here joins the one that is out, unless it is `fresh` (`readOwnPlayer`).
 */
export async function fetchMyPlayer(options: OwnReadOptions = {}): Promise<MyPlayer | 'none'> {
	try {
		return toMyPlayer(await readOwnPlayer(options));
	} catch (error) {
		if (isAppError(error) && error.status === 404) return 'none';
		throw error;
	}
}

/** A gender the app does not know is a server fault, as a code that does not parse. */
function toSignupDetails(dto: SignupDetailsOut): SignupDetails {
	const division = dto.gender_division;
	if (division !== 'mens' && division !== 'womens') {
		throw toAppError(new Error('me/signup-details sent a gender it does not know'));
	}
	return {
		firstName: dto.first_name,
		lastName: dto.last_name,
		birthYear: dto.birth_year,
		birthMonth: dto.birth_month,
		genderDivision: division,
		city: dto.city,
		region: dto.region,
		// Older backends don't send it.
		estimatedRating: dto.estimated_rating ?? null
	};
}

/**
 * `GET me/signup-details`: the details the account gave at sign-up, waiting for the player to
 * confirm or replace them (backend ADR 0094). `'none'` for a 404: no details wait, or the login
 * address is not verified. Throws an `AppError` for anything else.
 */
export async function fetchMySignupDetails({ api = appApi }: ApiOption = {}): Promise<
	SignupDetails | 'none'
> {
	try {
		return toSignupDetails(await unwrap(api.open.GET('/api/v1/me/signup-details')));
	} catch (error) {
		if (isAppError(error) && error.status === 404) return 'none';
		throw error;
	}
}

export type CreateMyPlayerResult =
	/** A new player (201), or the one the account has already (200, backend ADR 0094). */
	| { kind: 'created'; player: MyPlayer }
	/**
	 * The account has a player already (409, from a backend older than ADR 0094). Read it again
	 * with `fetchMyPlayer`.
	 */
	| { kind: 'conflict' }
	/**
	 * A 422 naming a missing detail: the backend holds none from sign-up and needs the body.
	 * A message per field (`first_name`, `birth_year` and so on).
	 */
	| { kind: 'needs-details'; fields: Record<string, string> }
	/** A 422 with nothing missing: the values were refused. A message per field. */
	| { kind: 'invalid'; fields: Record<string, string> }
	/** The age refusal. It holds for the rest of the session. */
	| { kind: 'refused' };

function isAgeRefusal(items: FieldError[]): boolean {
	return (
		items.length === 1 &&
		items[0].field === 'body.birth_month' &&
		items[0].code === 'invalid' &&
		items[0].message === AGE_REFUSAL_MESSAGE
	);
}

/**
 * Create the signed-in account's player with `POST me/player` (backend#124). With details stored
 * from sign-up (`fetchMySignupDetails`), `{}` confirms them and a body with the profile fields
 * replaces them (backend ADR 0094). Without, the backend uses the details its session holds from
 * sign-up, or else the body, which must carry the first and last name, birth year and month and
 * gender. A 201 or a 200 (the account had its player already) is `created`. Never send
 * `{}` for details the player has not seen: the body has no default, so no caller sends it by
 * leaving it out. Throws an `AppError` for
 * anything not in the result: a 401, a 403 (email not verified), a 404 or 405, a 5xx or no
 * answer.
 */
export async function createMyPlayer(
	body: PlayerCreateIn,
	{ api = appApi }: ApiOption = {}
): Promise<CreateMyPlayerResult> {
	const post = () => changeOwnPlayer(() => api.open.POST('/api/v1/me/player', { body }));
	let result: Awaited<ReturnType<typeof post>>;
	try {
		result = await post();
	} catch (cause) {
		throw toAppError(cause);
	}
	const { data, error, response } = result;
	if (response.ok && data) return { kind: 'created', player: toMyPlayer(data) };
	switch (response.status) {
		case 409:
			return { kind: 'conflict' };
		case 422: {
			// `AppError.fields` drops each item's code, so read the items here.
			const items = (error as { errors?: FieldError[] } | undefined)?.errors ?? [];
			if (isAgeRefusal(items)) return { kind: 'refused' };
			const fields: Record<string, string> = {};
			for (const [field, messages] of Object.entries(toAppError(error, response).fields)) {
				fields[field] = messages.join(' ');
			}
			const missing = items.some((item) => item.code === 'missing');
			return { kind: missing ? 'needs-details' : 'invalid', fields };
		}
	}
	throw toAppError(error, response);
}

/** The backend's name for a privacy setting, as `PrivacyIn` and its 422s name it. */
export function privacyField(key: PrivacyKey): keyof PrivacyIn {
	return key === 'name' ? 'name_format' : `${key}_visibility`;
}

function toMySettings(dto: MyPlayerOut): MySettings {
	const p = dto.privacy;
	return {
		displayName: dto.display_name,
		nameLocked: dto.name_format_locked,
		privacy: {
			stats: p.stats_visibility,
			club: p.club_visibility,
			city_region: p.city_region_visibility,
			gender_division: p.gender_division_visibility,
			age_group: p.age_group_visibility,
			search: p.search_visibility,
			ranking: p.ranking_visibility,
			area_ranking: p.area_ranking_visibility,
			picture: p.picture_visibility,
			name: p.name_format
		},
		pictureRelevant: dto.picture !== null || dto.picture_upload_allowed
	};
}

function toUpdateIn(change: MySettingsChange): PlayerUpdateIn {
	const body: PlayerUpdateIn = {};
	if (change.privacy) {
		const privacy: Record<string, string> = {};
		for (const [key, value] of Object.entries(change.privacy)) {
			privacy[privacyField(key as PrivacyKey)] = value;
		}
		body.privacy = privacy as PrivacyIn;
	}
	return body;
}

/**
 * The player's name, its lock and the privacy settings, or `null` when `me/player` answers a 404 or
 * 405 (no player to read). Throws an `AppError` for anything else.
 */
export async function fetchMySettings(options: OwnReadOptions = {}): Promise<MySettings | null> {
	try {
		return toMySettings(await readOwnPlayer(options));
	} catch (error) {
		if (isMissing(error)) return null;
		throw error;
	}
}

let saves = 0;

/**
 * How many times the player saved their name, place or privacy settings, or changed a club they are
 * in, since the app opened. A list kept in memory with the player's own row in it, such as a
 * ranking, may be out of date once this has moved.
 */
export const mySettingsSaves = (): number => saves;

/**
 * Count a change of the player's own that another feature sent, such as joining a club, so a kept
 * list isn't given back after it. Call it after an unclear answer too, because it may have worked.
 */
export function noteOwnChange(): void {
	saves++;
}

/**
 * Save a change with `PATCH me/player` and return the settings the backend now holds.
 * The backend decides what the player may change. Throws an `AppError` on failure.
 */
export async function updateMySettings(
	change: MySettingsChange,
	{ api = appApi }: ApiOption = {}
): Promise<MySettings> {
	const dto = await changeOwnPlayer(() =>
		unwrap(api.open.PATCH('/api/v1/me/player', { body: toUpdateIn(change) }))
	);
	saves++;
	return toMySettings(dto);
}

const toEmailChoices = (dto: MyPlayerOut): EmailChoices => ({
	recorded_match_emails: dto.recorded_match_emails,
	rating_change_emails: dto.rating_change_emails
});

/**
 * Which emails the signed-in player gets, or `null` when `me/player` answers a 404 or 405 (no
 * player to read). Throws an `AppError` for anything else.
 */
export async function fetchMyEmails(options: OwnReadOptions = {}): Promise<EmailChoices | null> {
	try {
		return toEmailChoices(await readOwnPlayer(options));
	} catch (error) {
		if (isMissing(error)) return null;
		throw error;
	}
}

/**
 * Turn one email on or off with `PATCH me/player`, sending only that choice, and return both as
 * the backend now holds them. Throws an `AppError` on failure.
 */
export async function updateMyEmail(
	key: EmailKey,
	on: boolean,
	{ api = appApi }: ApiOption = {}
): Promise<EmailChoices> {
	return toEmailChoices(
		await changeOwnPlayer(() =>
			unwrap(api.open.PATCH('/api/v1/me/player', { body: { [key]: on } }))
		)
	);
}

function toMyProfile(dto: MyPlayerOut): MyProfile {
	return {
		displayName: dto.display_name,
		nameLocked: dto.name_format_locked,
		birthMonth: dto.birth_month,
		birthYear: dto.birth_year,
		genderDivision: dto.gender_division,
		city: dto.city,
		region: dto.region,
		// Older backends don't send it.
		estimatedRating: dto.estimated_rating ?? null,
		picture: toPicture(dto.picture),
		pictureUploadAllowed: dto.picture_upload_allowed
	};
}

/**
 * Every profile detail the backend holds about the signed-in player, or `null` when `me/player`
 * answers a 404 or 405. Throws an `AppError` for anything else.
 */
export async function fetchMyProfile(options: OwnReadOptions = {}): Promise<MyProfile | null> {
	try {
		return toMyProfile(await readOwnPlayer(options));
	} catch (error) {
		if (isMissing(error)) return null;
		throw error;
	}
}

/**
 * Save where the player plays with `PATCH me/player`, sending only `city` and `region` (`null`
 * clears one), and return the profile the backend now holds. Throws an `AppError` on failure.
 */
export async function updateMyPlace(
	change: PlaceChange,
	{ api = appApi }: ApiOption = {}
): Promise<MyProfile> {
	const body: PlayerUpdateIn = { city: change.city, region: change.region };
	const dto = await changeOwnPlayer(() => unwrap(api.open.PATCH('/api/v1/me/player', { body })));
	saves++;
	return toMyProfile(dto);
}

/**
 * Remove the player's own estimated rating with `PATCH me/player`. The backend takes no other
 * value there, and never takes one again. Returns what it holds now, so null. A second removal
 * answers the same. Throws an `AppError` on failure.
 */
export async function removeMyEstimate({ api = appApi }: ApiOption = {}): Promise<string | null> {
	// openapi-fetch reads a field that can only be null as read-only and drops it from the body's
	// type, so this one body needs the cast.
	const body = { estimated_rating: null } as PlayerUpdateIn;
	const dto = await changeOwnPlayer(() => unwrap(api.open.PATCH('/api/v1/me/player', { body })));
	return dto.estimated_rating ?? null;
}

/** The name the picture goes under. The backend reads the bytes, not the name. */
const PICTURE_FILENAME = 'picture.jpg';

/** The multipart body of a picture upload, for the upload client: the file as `file`. */
export const pictureUpload = (file: Blob) => ({
	// Replaced by the file itself in `bodySerializer`: the generated type writes binary as a string.
	body: { file: PICTURE_FILENAME },
	bodySerializer: () => {
		const form = new FormData();
		form.set('file', file, PICTURE_FILENAME);
		return form;
	}
});

/**
 * Set the player's own picture with a multipart `POST me/player/picture`, the file as `file`
 * named `picture.jpg`, and return the profile the backend now holds (the answer is
 * `MyPlayerOut`). It goes through the upload client, with its longer timeout. The backend
 * decides who may upload: a 403 while it refuses (pictures off, 13 to 17, birth date not known,
 * blocked by a moderator), 413 or 422 for a file it can't use, 429 with `retryAfter` past the
 * day's limit and 503 when storage fails. Throws an `AppError` for each. A late answer for an
 * account that is gone is dropped by the caller, as for the other own-profile saves.
 */
export async function uploadMyPicture(
	file: Blob,
	{ api = appApi }: ApiOption = {}
): Promise<MyProfile> {
	const dto = await changeOwnPlayer(() =>
		unwrap(api.upload.POST('/api/v1/me/player/picture', pictureUpload(file)))
	);
	return toMyProfile(dto);
}

/**
 * Remove the player's own picture with `DELETE me/player/picture`. The backend answers 204
 * whether or not there was one. Throws an `AppError` on failure, with `retryAfter` on a 429.
 */
export async function removeMyPicture({ api = appApi }: ApiOption = {}): Promise<void> {
	await changeOwnPlayer(() => unwrap(api.open.DELETE('/api/v1/me/player/picture')));
}

/**
 * Report another player's picture to OPEN Moderators with
 * `POST players/{code}/picture/reports`, sending only the reason. The player never learns who
 * reported it. Throws an `AppError` on failure: a 404 when the picture is not shown to the
 * viewer anymore (or is their own), a 409 while the viewer's earlier report on it is open, and a
 * 429 with `retryAfter` past the day's limit.
 */
export async function reportPicture(
	code: string,
	reason: PictureReportReason,
	{ api = appApi }: ApiOption = {}
): Promise<void> {
	await unwrap(
		api.open.POST('/api/v1/players/{code}/picture/reports', {
			params: { path: { code } },
			body: { reason }
		})
	);
}

function toPlayerProfile(dto: PlayerProfileOut): PlayerProfile {
	return {
		code: dto.code,
		displayName: dto.display_name,
		city: dto.city,
		region: dto.region,
		genderDivision: dto.gender_division,
		// The type says it is always sent, but backend v0.1.3 and older send only an age group, which
		// the app never shows.
		age: dto.age ?? null,
		picture: toPicture(dto.picture)
	};
}

/** Runs a read and gives `null` for a 404, the backend's one answer for "not there or not yours". */
export async function nullOn404<T>(read: () => Promise<T>): Promise<T | null> {
	try {
		return await read();
	} catch (error) {
		if (isAppError(error) && error.status === 404) return null;
		throw error;
	}
}

/**
 * How to read a player. With `viewAs`, the backend answers as it answers another signed-in player
 * (backend ADR 0098), only for the signed-in player's own code. Left out, as it answers the
 * signed-in player.
 */
export type ReadOptions = ApiOption & { viewAs?: OpenComponents['schemas']['ViewAs'] };

/**
 * Another player's profile, from `GET players/{code}` (`get_player`). The code goes as typed:
 * the backend accepts any case and form and decides. `null` on a 404, which the backend sends
 * alike for an unknown or malformed code and an inactive account. Throws an `AppError` for
 * anything else.
 */
export async function fetchPlayerProfile(
	code: string,
	{ api = appApi, viewAs }: ReadOptions = {}
): Promise<PlayerProfile | null> {
	return nullOn404(async () => {
		return toPlayerProfile(
			await unwrap(
				api.open.GET('/api/v1/players/{code}', {
					params: { path: { code }, query: { view_as: viewAs } }
				})
			)
		);
	});
}

/**
 * Whether `code` is the signed-in player's own, asked with one preview read of the profile, for
 * when their own player can't be read. The backend previews only your own player: a 404 or a 422
 * `not_own_player` means it is not yours. Throws an `AppError` for anything else.
 */
export async function isOwnPlayer(
	code: string,
	{ api = appApi }: ApiOption = {}
): Promise<boolean> {
	try {
		await unwrap(
			api.open.GET('/api/v1/players/{code}', {
				params: { path: { code }, query: { view_as: 'signed_in' } }
			})
		);
		return true;
	} catch (error) {
		if (!isAppError(error)) throw error;
		const codes = error.fieldCodes?.['query.view_as'];
		if (error.status === 404 || codes?.includes('not_own_player')) return false;
		throw error;
	}
}

/**
 * The rating engine's version, from `GET status/ratings` (`status_ratings`, public), for the link
 * to how reliability is calculated (frontend#576). Each function this makes reads once and keeps
 * the answer, so a page load asks at most once. `null` on any failure or an answer with no version:
 * the link is then left out.
 */
export function createEngineVersion({ api = appApi }: ApiOption = {}): () => Promise<
	string | null
> {
	async function readOnce(): Promise<string | null> {
		try {
			// `unwrap` does not check the body, so it may be anything, even null.
			const dto: unknown = await unwrap(api.open.GET('/api/v1/status/ratings'));
			if (typeof dto !== 'object' || dto === null || !('engine_version' in dto)) return null;
			return typeof dto.engine_version === 'string' ? dto.engine_version : null;
		} catch {
			return null;
		}
	}
	let read: Promise<string | null> | null = null;
	return () => {
		read ??= readOnce();
		return read;
	};
}

/** The app's one engine version read, kept for the page load. */
export const engineVersion = createEngineVersion();

/**
 * A player's current ratings, from `GET players/{code}/ratings` (backend#53). `null` on a 404,
 * which the backend sends alike for an unknown code and an inactive account. Every signed-in
 * player sees them (backend ADR 0097), only singles and doubles while the gender is
 * hidden from them. Throws an `AppError` for anything else.
 */
export async function fetchRatings(
	code: string,
	{ api = appApi, viewAs }: ReadOptions = {}
): Promise<PlayerRatings | null> {
	return nullOn404(async () => {
		const dto = await unwrap(
			api.open.GET('/api/v1/players/{code}/ratings', {
				params: { path: { code }, query: { view_as: viewAs } }
			})
		);
		return toPlayerRatings(dto);
	});
}

/**
 * One page of a player's rating history, newest first, from `GET players/{code}/rating-history`
 * (`list_player_rating_history`, backend#53). `null` on a 404, which the backend sends alike for
 * an unknown code and an inactive account. Every signed-in player sees it (backend ADR 0097),
 * without the doubles categories while the gender is hidden from them. Throws an
 * `AppError` for anything else.
 */
export async function fetchRatingHistory(
	code: string,
	offset = 0,
	{ api = appApi, limit = HISTORY_PAGE_SIZE, viewAs }: ReadOptions & { limit?: number } = {}
): Promise<RatingHistoryPage | null> {
	return nullOn404(async () => {
		const dto = await unwrap(
			api.open.GET('/api/v1/players/{code}/rating-history', {
				params: { path: { code }, query: { limit, offset, view_as: viewAs } }
			})
		);
		return toRatingHistoryPage(dto);
	});
}

/**
 * A player's stats per format, from `GET players/{code}/stats` (`get_player_stats`). `null` on a
 * 404, which the backend sends alike for an unknown code, an inactive account and stats the
 * player keeps private (`stats_visibility`). The player always sees their own. Throws an
 * `AppError` for anything else.
 */
export async function fetchPlayerStats(
	code: string,
	{ api = appApi, viewAs }: ReadOptions = {}
): Promise<PlayerStats | null> {
	return nullOn404(async () => {
		const dto = await unwrap(
			api.open.GET('/api/v1/players/{code}/stats', {
				params: { path: { code }, query: { view_as: viewAs } }
			})
		);
		return toPlayerStats(dto);
	});
}

/**
 * The days you played in the last year, from `GET me/insights/activity` (`get_my_activity`). It is
 * always about the signed-in player, whichever page asks, so only your own page may ask. Throws an
 * `AppError` on a failure.
 */
export async function fetchMyActivity({ api = appApi }: ApiOption = {}): Promise<Activity> {
	const dto = await unwrap(api.open.GET('/api/v1/me/insights/activity'));
	return {
		start: dto.start_date,
		end: dto.end_date,
		days: dto.days.map((day) => ({ date: day.played_on, matches: day.matches_played }))
	};
}

/**
 * Your own recap of a calendar `year`, from `GET me/insights/recap` (`get_my_season_recap`). It
 * always answers for the signed-in player, whichever page asks, so only your own page may ask.
 * Everything is as sent. Throws an `AppError` on a failure.
 */
export async function fetchMySeasonRecap(
	year: number,
	{ api = appApi }: ApiOption = {}
): Promise<SeasonRecap> {
	const dto = await unwrap(
		api.open.GET('/api/v1/me/insights/recap', { params: { query: { year } } })
	);
	return { year: dto.year, ...toRecapCounts(dto), ratings: toRecapRatings(dto.ratings) };
}

type SeasonRecapOut = OpenComponents['schemas']['SeasonRecapOut'];

/** The counts every recap has, as sent. */
export function toRecapCounts(dto: Omit<SeasonRecapOut, 'year' | 'ratings'>): RecapCounts {
	return {
		state: dto.state,
		minimum: dto.minimum,
		needed: dto.needed,
		matchesPlayed: dto.matches_played,
		daysPlayed: dto.days_played,
		bestWinStreak: dto.best_win_streak,
		closeGames: { won: dto.close_games.won, lost: dto.close_games.lost },
		partner: dto.partner && {
			matchesTogether: dto.partner.matches_together,
			doublesMatches: dto.partner.doubles_matches
		}
	};
}

/** The ratings around a year or a month, as sent. */
export function toRecapRatings(ratings: SeasonRecapOut['ratings']): YearRating[] {
	return ratings.map((rating) => ({
		format: rating.rating_format,
		firstRated: rating.first_rated,
		before: rating.before && toStoredRating(rating.before),
		after: toStoredRating(rating.after)
	}));
}

function toStoredRating(dto: OpenComponents['schemas']['StoredRatingOut']): StoredRating {
	return {
		value: dto.rating,
		reliabilityLevel: dto.reliability_level,
		demonstration: dto.demonstration
	};
}

/**
 * A player's record with each partner, from `GET players/{code}/stats/partners`
 * (`list_player_partner_stats`), in the order sent. `null` on a 404, which the backend sends alike
 * for an unknown code, an inactive account, and partners kept private by `stats_visibility`
 * (backend ADR 0097). The player always sees their own. Throws an `AppError` for anything
 * else.
 */
export async function fetchPartnerStats(
	code: string,
	{ api = appApi, viewAs }: ReadOptions = {}
): Promise<PartnerStats | null> {
	return nullOn404(async () => {
		const dto = await unwrap(
			api.open.GET('/api/v1/players/{code}/stats/partners', {
				params: { path: { code }, query: { view_as: viewAs } }
			})
		);
		return toPartnerStats(dto);
	});
}

/**
 * The record of `code` against `opponent`, from `code`'s side, from
 * `GET players/{code}/stats/head-to-head/{opponent_code}` (`get_player_head_to_head`). `null` on a
 * 404, which the backend sends alike for an unknown code, an inactive account, and a record that
 * neither player's settings let the viewer see. Either of the two players always sees it. Throws
 * an `AppError` for anything else.
 */
export async function fetchHeadToHead(
	code: string,
	opponent: string,
	{ api = appApi }: ApiOption = {}
): Promise<HeadToHead | null> {
	return nullOn404(async () => {
		const dto = await unwrap(
			api.open.GET('/api/v1/players/{code}/stats/head-to-head/{opponent_code}', {
				params: { path: { code, opponent_code: opponent } }
			})
		);
		return toHeadToHead(dto);
	});
}
