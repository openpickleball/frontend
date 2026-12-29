/**
 * Made-up data for the mocks. Every name, email, code and score here is invented.
 * Never put a real player here (CONTRIBUTING.md).
 *
 * Codes are built with the domain's `buildCode`, so they pass the same check as the
 * backend's. All emails use example.com.
 *
 * Logins (all use `MOCK_PASSWORD`):
 * - `player@example.com`: verified, owns Tamsin Vale, the "you" of the mockups.
 * - `unverified@example.com`: has not verified its email and has no player yet.
 * - `<first name>@example.com` for the other players, so you can sign in as the
 *   other side of a match and confirm it. `kit@example.com` owns Kit Ashdown, the one player
 *   with a made-up profile picture. `juniper@example.com` owns Juniper A., aged 13 to 17, who
 *   may not upload a picture.
 * - `organizer@example.com`: an admin of a made-up verified organizer, with no two-factor yet.
 * - `manager@example.com`: a match manager of the same organizer and a member of a made-up
 *   unverified one, with two-factor on. Sign in with `MOCK_TOTP_CODE`.
 * - `captain@example.com`: Marit Holloway, with two-factor on, the admin of two more made-up
 *   organizers: an unverified one (`MALLOWFEN`) and a verified one (`BRACKENMOOR`). For the
 *   Members page, with members of every kind: `scorer@example.com` (Corin Ashby, in both),
 *   `keeper@example.com` (a long name), `steward@example.com` (no player), and Saul's inactive
 *   account. None of them shows in search or on Rankings.
 * - `twofactor@example.com`: two-factor on. Sign in with `MOCK_TOTP_CODE` or a recovery code.
 * - `moderator@example.com`: must have two-factor (as staff and moderators must) and has none,
 *   so the OPEN API answers 403 `mfa_required`.
 * - `staff@example.com`: staff, with two-factor on (sign in with `MOCK_TOTP_CODE`). Deleting
 *   the account is refused with 409.
 * - `agreements@example.com`: accepted older versions of both the Terms of Service and the
 *   Privacy Policy, so the OPEN API answers 403 `agreements_required` until it accepts both.
 * - `privacy@example.com`: accepted the current Terms of Service and an older Privacy Policy.
 * - `passkey@example.com`: verified, with no two-factor and no passkey yet, for adding one.
 * - `warden@example.com`: Isolde Fernhollow, with two-factor on, an admin of two made-up clubs:
 *   `GRANTED_CLUB`, whose name is in use and so locked, and `TARNWICK_CLUB`.
 * - `secondadmin@example.com`: Rowan Thackeray, the other admin of `TARNWICK_CLUB`, with no
 *   two-factor, so the warden is the last admin who can act there.
 * - `bothroles@example.com`: Linnea Marrowby, with two-factor on, an admin of `GRANTED_CLUB` and
 *   of a verified organizer (`SALTMARSH`) that no club allows yet.
 * - `caretaker@example.com`: an admin of `GRANTED_CLUB`, with no two-factor.
 * The accounts above with no name have no player yet. Every other account accepted the current versions.
 */
import { ALPHABET, buildCode } from '../domain/codes';
import type { components } from '../api/generated/open';
import { ratingLabels } from './rating-labels';

type PrivacyOut = components['schemas']['PrivacyOut'];
type RatingOut = components['schemas']['RatingOut'];
type RatingFormat = components['schemas']['RatingFormat'];
/** A player's ratings keyed by format, as `PlayerRatingsOut.ratings`. */
export type RatingsByFormat = components['schemas']['PlayerRatingsOut']['ratings'];

/**
 * MOCK ONLY. Not a real password: it exists so the mock login has something to check.
 * Never use a value like this anywhere real.
 */
export const MOCK_PASSWORD = 'mock-only-pass-1234';

/** Keys the mock accepts without any mail having been sent, so deep links work. */
export const MOCK_KEYS = {
	/** Verifies `unverified@example.com`. */
	verifyEmail: 'mock-verify-key',
	/** Resets the password of `player@example.com`. */
	resetPassword: 'mock-reset-key',
	/**
	 * Downloads the data export of the account that asked for it, once. Every request gets this
	 * key, so the e2e test and the dev mock can open `/account/export/mock-export-key`.
	 */
	dataExport: 'mock-export-key',
	/**
	 * Joins `player@example.com` to the verified `BRACKENMOOR` as a match manager, once, at
	 * `/organizer/invites/{key}`. In the shape the backend makes: 43 characters, safe in a URL.
	 */
	organizerInvite: 'made-up_organizer-invite'.padEnd(43, '0'),
	/** Makes `player@example.com` an admin of `TARNWICK_CLUB`, once, at `/clubs/invites/{key}`. */
	clubInvite: 'made-up_club-invite'.padEnd(43, '0')
} as const;

export const VERIFIED_EMAIL = 'player@example.com';
export const UNVERIFIED_EMAIL = 'unverified@example.com';
export const ORGANIZER_EMAIL = 'organizer@example.com';
export const TWO_FACTOR_EMAIL = 'twofactor@example.com';
export const MFA_REQUIRED_EMAIL = 'moderator@example.com';
export const MANAGER_EMAIL = 'manager@example.com';
export const CAPTAIN_EMAIL = 'captain@example.com';
export const SCORER_EMAIL = 'scorer@example.com';
export const KEEPER_EMAIL = 'keeper@example.com';
export const STEWARD_EMAIL = 'steward@example.com';
export const WARDEN_EMAIL = 'warden@example.com';
export const SECOND_ADMIN_EMAIL = 'secondadmin@example.com';
export const BOTH_ROLES_EMAIL = 'bothroles@example.com';
export const CARETAKER_EMAIL = 'caretaker@example.com';
export const STAFF_EMAIL = 'staff@example.com';
export const AGREEMENTS_BOTH_EMAIL = 'agreements@example.com';
export const AGREEMENTS_PRIVACY_EMAIL = 'privacy@example.com';
export const PASSKEY_EMAIL = 'passkey@example.com';
/**
 * Verified, with no player and sign-up details still waiting: its password changed before it
 * verified, so verifying made no player (backend ADR 0094). The app asks it to check them.
 */
export const WAITING_EMAIL = 'waiting@example.com';

/** The agreements a player accepts, as the schema's `Agreement` names them. */
export type AgreementName = components['schemas']['Agreement'];

/** Made-up versions for the mocks. They do not have to match the backend's current ones. */
export const AGREEMENT_VERSIONS: Readonly<Record<AgreementName, number>> = {
	terms_of_service: 3,
	privacy_policy: 8
};

/**
 * MOCK ONLY. The mock accepts this as the current code of every authenticator app, at any time.
 */
export const MOCK_TOTP_CODE = '123456';

/** MOCK ONLY. A made-up setup key (base32), the same for every account the mock sets up. */
export const MOCK_TOTP_SECRET = 'MOCKSECRETAAAAAAAAAAAAAAAAAAAAAA';

/** MOCK ONLY. The unused recovery codes of `twofactor@example.com`. Each works once. */
export const MOCK_RECOVERY_CODES = [
	'mock0001',
	'mock0002',
	'mock0003',
	'mock0004',
	'mock0005',
	'mock0006',
	'mock0007',
	'mock0008',
	'mock0009',
	'mock0010'
] as const;

/** The roles of an organizer member, as the schema's `MemberRole` lists them. */
export const MEMBER_ROLES = ['admin', 'match_manager'] as const;

/** A made-up organizer, as `GET organizer/organizers` lists it. */
export type FixtureMembership = {
	organizer: string;
	name: string;
	role: (typeof MEMBER_ROLES)[number];
	verified: boolean;
	verification_requested: boolean;
	in_trial: boolean;
	/** Whether an admin put the organizer on the public listing. */
	listed: boolean;
	trial: { confirmed_matches: number; earliest_end: string; matches_required: number } | null;
};

/** A made-up club, which may allow organizers to name it on their Events. */
export type FixtureClub = {
	code: string;
	name: string;
	city: string;
	region: string;
	/** OPEN moderators took its page down: only its admins can read it. */
	takenDown?: boolean;
	/** Its picture's version, which is part of its addresses. None for a fixture club at first. */
	picture?: { version: string } | null;
	/** OPEN moderators stopped its picture uploads. */
	pictureBlocked?: boolean;
};

/** Made-up club codes: `C-JNPR-4CRG`, `C-MRSH-7W13` and `C-TRNW-5KPP`. */
export const GRANTED_CLUB = buildCode('club', 'JNPR4CR');
export const UNGRANTED_CLUB = buildCode('club', 'MRSH7W1');
/** No Event and no match names it, so its admins can still rename it. */
export const TARNWICK_CLUB = buildCode('club', 'TRNW5KP');

export const CLUBS: readonly FixtureClub[] = [
	{ code: GRANTED_CLUB, name: 'Juniper Court Club', city: 'Brindlequay', region: 'North Fen' },
	{ code: UNGRANTED_CLUB, name: 'Marshwalk Racquet Club', city: 'Oxley Mead', region: 'North Fen' },
	{ code: TARNWICK_CLUB, name: 'Tarnwick Paddle Club', city: 'Tarnwick', region: 'North Fen' }
];

/** A made-up organizer, and the clubs that allow it to name them (`ClubOrganizerGrant`). */
export type FixtureOrganizer = {
	code: string;
	name: string;
	verified: boolean;
	clubGrants: readonly { club: string; createdAt: string }[];
	/** An open verification request, with its checks, and a moderator's question if one is open. */
	request?: FixtureVerificationRequest;
};

/** A made-up open verification request (`get_organizer_verification_request`). */
export type FixtureVerificationRequest = {
	createdAt: string;
	domainToken: string;
	domainCheck: 'not_run' | 'passed' | 'failed';
	domainCheckedAt: string | null;
	listingCheck: 'not_run' | 'passed' | 'failed';
	listingsCheckedAt: string | null;
	question: { note: string; askedAt: string; answerBy: string } | null;
};

/** Made-up organizer codes. The app does not parse organizer codes. */
export const LARKSPUR = 'G-K7MQ-2RD4';
export const THISTLE_BAY = 'G-WN3P-8TQX';
/** The two organizers of `captain@example.com`: the first is not verified, the second is. */
export const MALLOWFEN = 'G-M4WF-9NQ2';
export const BRACKENMOOR = 'G-BR7K-3MXR';
/** The organizer of `bothroles@example.com`, verified. No club allows it from the start. */
export const SALTMARSH = 'G-S4TM-6HQW';

export const ORGANIZERS: readonly FixtureOrganizer[] = [
	{
		code: LARKSPUR,
		name: 'Larkspur Paddle League',
		verified: true,
		clubGrants: [{ club: GRANTED_CLUB, createdAt: '2026-09-01T12:00:00Z' }]
	},
	{
		code: THISTLE_BAY,
		name: 'Thistle Bay Social',
		verified: false,
		clubGrants: [],
		// Open, with a moderator's question, so the app has every state to show.
		request: {
			createdAt: '2026-12-03T10:00:00Z',
			domainToken: '8fQ2xL7vNc3RkT9wYp4HbZ',
			domainCheck: 'failed',
			domainCheckedAt: '2026-12-04T09:12:00Z',
			listingCheck: 'passed',
			listingsCheckedAt: '2026-12-04T09:12:00Z',
			question: {
				note: 'Your listing links go to a page with no dates. Can you add a link to a past event that shows its results?',
				askedAt: '2026-12-04T10:00:00Z',
				answerBy: '2026-12-18T15:00:00Z'
			}
		}
	},
	{ code: MALLOWFEN, name: 'Mallowfen Paddle Crew', verified: false, clubGrants: [] },
	{ code: BRACKENMOOR, name: 'Brackenmoor Ladder', verified: true, clubGrants: [] },
	{ code: SALTMARSH, name: 'Saltmarsh Open Play', verified: true, clubGrants: [] }
];

function membership(
	code: string,
	role: FixtureMembership['role'],
	trial: FixtureMembership['trial'] = null
): FixtureMembership {
	const organizer = ORGANIZERS.find((o) => o.code === code) as FixtureOrganizer;
	return {
		organizer: organizer.code,
		name: organizer.name,
		role,
		verified: organizer.verified,
		verification_requested: organizer.request !== undefined,
		in_trial: trial !== null,
		listed: false,
		trial
	};
}

/**
 * A made-up Event. `hasMatches` stands for a match that names it, which locks its name and dates
 * and blocks a delete. `hasUploads` stands for a results file, which blocks a delete too.
 */
export type FixtureEvent = {
	code: string;
	name: string;
	kind: 'tournament' | 'league' | 'rec_verified';
	organizer: string;
	club: string | null;
	startDate: string;
	endDate: string;
	hasMatches: boolean;
	hasUploads: boolean;
};

export const EVENTS: readonly FixtureEvent[] = [
	{
		code: 'E-SEED-0001',
		name: 'Larkspur Winter League',
		kind: 'league',
		organizer: LARKSPUR,
		club: GRANTED_CLUB,
		startDate: '2026-11-02',
		endDate: '2026-12-14',
		hasMatches: true,
		hasUploads: false
	},
	{
		code: 'E-SEED-0002',
		name: 'Larkspur Fall Classic',
		kind: 'tournament',
		organizer: LARKSPUR,
		club: null,
		startDate: '2026-10-10',
		endDate: '2026-10-11',
		hasMatches: false,
		hasUploads: false
	},
	{
		code: 'E-SEED-0003',
		name: 'Larkspur Rec Night',
		kind: 'rec_verified',
		organizer: LARKSPUR,
		club: null,
		startDate: '2026-09-03',
		endDate: '2026-09-03',
		hasMatches: false,
		hasUploads: true
	}
];

export type PlayerKey =
	| 'tamsin'
	| 'oren'
	| 'bea'
	| 'kit'
	| 'rosa'
	| 'idris'
	| 'nell'
	| 'saul'
	| 'juniper'
	| 'wren'
	| 'captain'
	| 'scorer'
	| 'keeper'
	| 'warden'
	| 'secondadmin'
	| 'bothroles'
	| 'perrin'
	| 'odalys';

export type FixtureAccount = {
	email: string;
	password: string;
	verified: boolean;
	/** An inactive account's player shows as "Inactive player" to everyone else. */
	active: boolean;
	/** Two-factor (TOTP) is on, with recovery codes. */
	twoFactor?: boolean;
	/** Its organizer memberships. */
	organizers?: FixtureMembership[];
	/** The codes of the clubs it is an admin of. */
	clubs?: readonly string[];
	/** Must have two-factor, as staff and moderators must (ADR 0043). */
	mfaRequired?: boolean;
	/** A staff account: the backend refuses to delete it from the app. */
	staff?: boolean;
	/** The agreement versions it accepted. Left out: the current ones. */
	accepted?: Record<AgreementName, number>;
	/**
	 * Sign-up details still waiting (backend `SignupHold`), stored under an older password, so
	 * they wait for the player to confirm or replace them.
	 */
	signupDetails?: FixtureSignupDetails;
};

/** Made-up sign-up details, in the mock store's shape. */
export type FixtureSignupDetails = {
	birthYear: number;
	birthMonth: number;
	genderDivision: 'mens' | 'womens';
	firstName: string;
	lastName: string;
	city: string;
	region: string;
};

export type FixturePlayer = {
	key: PlayerKey;
	code: string;
	/** "First Last", as the backend builds it for an adult. */
	displayName: string;
	/** Every fixture player has an account. */
	accountEmail: string;
	firstName: string;
	lastName: string;
	birthYear: number;
	birthMonth: number;
	genderDivision: 'mens' | 'womens';
	city: string;
	region: string;
	privacy: PrivacyOut;
	/**
	 * The version of the player's made-up profile picture (`mock-pictures.ts`), or left out for
	 * none. The mock serves it at `/api/v1/players/{code}/picture/{version}/{size}`.
	 */
	picture?: string;
};

const signedIn: PrivacyOut = {
	city_region_visibility: 'signed_in',
	stats_visibility: 'signed_in',
	home_club_visibility: 'signed_in',
	club_visibility: 'signed_in',
	gender_division_visibility: 'signed_in',
	age_group_visibility: 'signed_in',
	search_visibility: 'signed_in',
	ranking_visibility: 'signed_in',
	area_ranking_visibility: 'signed_in',
	picture_visibility: 'signed_in',
	name_format: 'full'
};

/**
 * The ranking players' settings: everything shown to signed-in players, but kept out of Find
 * players, so they appear on Rankings and their profiles without crowding the search fixtures.
 */
export const RANKING_PRIVACY: PrivacyOut = { ...signedIn, search_visibility: 'private' };

type Profile = {
	born: readonly [year: number, month: number];
	division: 'mens' | 'womens';
	/** City and region, or empty. */
	place?: readonly [city: string, region: string];
};

/** Every fixture player is an adult who shows their full name, "First Last". */
function player(
	key: PlayerKey,
	random: string,
	displayName: string,
	profile: Profile,
	privacy: PrivacyOut = signedIn
): FixturePlayer {
	const [city, region] = profile.place ?? ['', ''];
	const [firstName, lastName] = displayName.split(' ');
	return {
		key,
		code: buildCode('player', random),
		displayName,
		accountEmail: key === 'tamsin' ? VERIFIED_EMAIL : `${key}@example.com`,
		firstName,
		lastName,
		birthYear: profile.born[0],
		birthMonth: profile.born[1],
		genderDivision: profile.division,
		city,
		region,
		privacy
	};
}

// Invented place names, made up for the mocks.
export const PLAYERS: readonly FixturePlayer[] = [
	player('tamsin', '4RWN8TQ', 'Tamsin Vale', {
		born: [1988, 4],
		division: 'womens',
		place: ['Zorvale', 'Quenmarch']
	}),
	player('oren', '9HJD3XK', 'Oren Quill', {
		born: [1979, 11],
		division: 'mens',
		place: ['Zorvale', 'Quenmarch']
	}),
	// Hides her gender division, so the profile shows only her age.
	player(
		'bea',
		'M2CF7YP',
		'Bea Marlowe',
		{ born: [1995, 2], division: 'womens' },
		{ ...signedIn, gender_division_visibility: 'private' }
	),
	// The one player with a profile picture, shown to signed-in players (frontend#273).
	{
		...player('kit', 'T6BZ0NQ', 'Kit Ashdown', {
			born: [2001, 7],
			division: 'mens',
			place: ['Plinthaven', 'Ostrevain']
		}),
		picture: 's1'
	},
	// Hides both, so the profile shows neither.
	player(
		'rosa',
		'5XEGK8M',
		'Rosa Fenwick',
		{ born: [1964, 9], division: 'womens' },
		{ ...signedIn, gender_division_visibility: 'private', age_group_visibility: 'private' }
	),
	// Keeps where they play to themselves, so other players see no city or region on the profile
	// page. Ratings stay shown to signed-in players: no setting hides them (backend ADR 0097).
	player(
		'idris',
		'A7VH2DS',
		'Idris Coldwell',
		{ born: [1990, 1], division: 'mens', place: ['Plinthaven', 'Ostrevain'] },
		{ ...signedIn, city_region_visibility: 'private' }
	),
	// Keeps the stats and the gender division to themselves: other players get a 404 for the
	// stats, and only her singles and doubles ratings. Her matches and rating history show to every
	// signed-in player (backend ADR 0097).
	player(
		'nell',
		'G3QY6JZ',
		'Nell Brightwater',
		{ born: [1983, 5], division: 'womens', place: ['Brindlequay', ''] },
		{ ...signedIn, stats_visibility: 'private', gender_division_visibility: 'private' }
	),
	// The one hidden player: an inactive account, not a deleted one, so everyone else sees
	// "Inactive player".
	player('saul', 'W8KN4FT', 'Saul Pemberly', { born: [1972, 12], division: 'mens' })
];

/** The made-up player with a profile picture that signed-in players see. */
export const PICTURE_PLAYER = PLAYERS.find((p) => p.picture !== undefined) as FixturePlayer;

/** Born in January fifteen years ago, so always 14 or 15: 13 to 17, whatever today is. */
const MINOR_BIRTH_YEAR = new Date().getUTCFullYear() - 15;

/**
 * A made-up player aged 13 to 17, kept out of `PLAYERS` (which are all adults). Every setting
 * starts private and the name shows as "First L.", as `create_player` sets them for a player
 * that age, and the backend lets them upload no profile picture.
 */
export const MINOR_PLAYER: FixturePlayer = {
	key: 'juniper',
	code: buildCode('player', 'J5PR2WX'),
	displayName: 'Juniper A.',
	accountEmail: 'juniper@example.com',
	firstName: 'Juniper',
	lastName: 'Askew',
	birthYear: MINOR_BIRTH_YEAR,
	birthMonth: 1,
	genderDivision: 'womens',
	city: 'Brindlequay',
	region: '',
	privacy: {
		city_region_visibility: 'private',
		stats_visibility: 'private',
		home_club_visibility: 'private',
		club_visibility: 'private',
		gender_division_visibility: 'private',
		age_group_visibility: 'private',
		search_visibility: 'private',
		ranking_visibility: 'private',
		area_ranking_visibility: 'private',
		picture_visibility: 'private',
		name_format: 'first_last_initial'
	}
};

/** A fixture player whose birth year and month were removed. */
type FixturePlayerWithoutBirthDate = Omit<FixturePlayer, 'birthYear' | 'birthMonth'> & {
	birthYear: null;
	birthMonth: null;
};

/**
 * A made-up player whose birth year and month a moderator removed, kept out of `PLAYERS`. The
 * backend shares no such player with a partner app (`shares_with_partners`).
 */
export const NO_BIRTH_DATE_PLAYER: FixturePlayerWithoutBirthDate = {
	...MINOR_PLAYER,
	key: 'wren',
	code: buildCode('player', 'K7XM2PD'),
	displayName: 'Wren S.',
	accountEmail: 'wren@example.com',
	firstName: 'Wren',
	lastName: 'Solberry',
	birthYear: null,
	birthMonth: null
};

/**
 * Made-up players for an organizer's Members page, kept out of `PLAYERS`. Nothing about them shows
 * to other players, so search and Rankings stay as they are.
 */
const hidden = MINOR_PLAYER.privacy;
export const MEMBER_PLAYERS: readonly FixturePlayer[] = [
	player(
		'captain',
		'H9CPT4N',
		'Marit Holloway',
		{ born: [1981, 6], division: 'womens' },
		{ ...hidden, name_format: 'full' }
	),
	player(
		'scorer',
		'M6SCR2K',
		'Corin Ashby',
		{ born: [1992, 10], division: 'mens' },
		{ ...hidden, name_format: 'full' }
	),
	// A long name with no place to break, for a 320px screen.
	player(
		'keeper',
		'Q3XNG7D',
		'Maximilienne Quillfeatherstonehaughworthington',
		{ born: [1970, 3], division: 'womens' },
		{ ...hidden, name_format: 'full' }
	)
];

/** Made-up players who are admins of clubs. As hidden as `MEMBER_PLAYERS`. */
export const CLUB_PLAYERS: readonly FixturePlayer[] = [
	player(
		'warden',
		'W8RDN4C',
		'Isolde Fernhollow',
		{ born: [1976, 5], division: 'womens' },
		{ ...hidden, name_format: 'full' }
	),
	player(
		'secondadmin',
		'T5SCN7B',
		'Rowan Thackeray',
		{ born: [1990, 12], division: 'mens' },
		{ ...hidden, name_format: 'full' }
	),
	player(
		'bothroles',
		'N2BTH6F',
		'Linnea Marrowby',
		{ born: [1984, 1], division: 'womens' },
		{ ...hidden, name_format: 'full' }
	)
];

/**
 * Two made-up players who play only each other, with more confirmed matches than a page holds, so
 * a profile other than your own has a Show more. Kept out of `PLAYERS`, search and Rankings.
 */
const unlisted: PrivacyOut = {
	...signedIn,
	search_visibility: 'private',
	ranking_visibility: 'private',
	area_ranking_visibility: 'private'
};
export const MANY_MATCHES_PLAYER = player(
	'perrin',
	'R4MNY8K',
	'Perrin Lockhollow',
	{ born: [1986, 8], division: 'mens' },
	unlisted
);
export const MANY_MATCHES_PLAYERS: readonly FixturePlayer[] = [
	MANY_MATCHES_PLAYER,
	player('odalys', 'V7MNY3T', 'Odalys Thornbury', { born: [1977, 2], division: 'womens' }, unlisted)
];

/** The organizers of the accounts that have a player. */
const PLAYER_ORGANIZERS: Partial<Record<PlayerKey, FixtureMembership[]>> = {
	// Inactive, so an admin sees the code and no name, and can't make it an admin.
	saul: [membership(MALLOWFEN, 'match_manager')],
	captain: [membership(MALLOWFEN, 'admin'), membership(BRACKENMOOR, 'admin')],
	scorer: [membership(MALLOWFEN, 'match_manager'), membership(BRACKENMOOR, 'match_manager')],
	keeper: [membership(MALLOWFEN, 'match_manager')],
	bothroles: [membership(SALTMARSH, 'admin')]
};

/**
 * The players who joined a club, by code. The backend lists only those who show their clubs and are in
 * search, with an active account: `saul` and the player aged 13 to 17 are in the club and not listed.
 */
export const CLUB_MEMBERS: readonly { club: string; player: string }[] = [
	...PLAYERS.filter((p) => p.key !== 'tamsin'),
	MINOR_PLAYER
].map((p) => ({ club: GRANTED_CLUB, player: p.code }));

/** The clubs each account with a player is an admin of. */
const PLAYER_CLUBS: Partial<Record<PlayerKey, readonly string[]>> = {
	warden: [GRANTED_CLUB, TARNWICK_CLUB],
	secondadmin: [TARNWICK_CLUB],
	bothroles: [GRANTED_CLUB]
};

/** The accounts with a player that have two-factor on. */
const PLAYERS_WITH_TWO_FACTOR: readonly PlayerKey[] = ['captain', 'warden', 'bothroles'];

export const ACCOUNTS: readonly FixtureAccount[] = [
	...[
		...PLAYERS,
		MINOR_PLAYER,
		NO_BIRTH_DATE_PLAYER,
		...MEMBER_PLAYERS,
		...CLUB_PLAYERS,
		...MANY_MATCHES_PLAYERS
	].map((p) => {
		const organizers = PLAYER_ORGANIZERS[p.key];
		const clubs = PLAYER_CLUBS[p.key];
		return {
			email: p.accountEmail,
			password: MOCK_PASSWORD,
			verified: true,
			active: p.key !== 'saul',
			...(PLAYERS_WITH_TWO_FACTOR.includes(p.key) ? { twoFactor: true } : {}),
			...(organizers ? { organizers } : {}),
			...(clubs ? { clubs } : {})
		};
	}),
	{
		email: STEWARD_EMAIL,
		password: MOCK_PASSWORD,
		verified: true,
		active: true,
		organizers: [membership(MALLOWFEN, 'match_manager')]
	},
	{
		email: CARETAKER_EMAIL,
		password: MOCK_PASSWORD,
		verified: true,
		active: true,
		clubs: [GRANTED_CLUB]
	},
	{ email: UNVERIFIED_EMAIL, password: MOCK_PASSWORD, verified: false, active: true },
	{
		email: ORGANIZER_EMAIL,
		password: MOCK_PASSWORD,
		verified: true,
		active: true,
		organizers: [membership(LARKSPUR, 'admin')]
	},
	{
		email: MANAGER_EMAIL,
		password: MOCK_PASSWORD,
		verified: true,
		active: true,
		twoFactor: true,
		organizers: [
			// In its trial, with 3 of 10 matches confirmed, so the Organize page has that state to show.
			membership(LARKSPUR, 'match_manager', {
				confirmed_matches: 3,
				matches_required: 10,
				earliest_end: '2026-12-28'
			}),
			membership(THISTLE_BAY, 'admin')
		]
	},
	{
		email: TWO_FACTOR_EMAIL,
		password: MOCK_PASSWORD,
		verified: true,
		active: true,
		twoFactor: true
	},
	{
		email: MFA_REQUIRED_EMAIL,
		password: MOCK_PASSWORD,
		verified: true,
		active: true,
		mfaRequired: true
	},
	{
		email: STAFF_EMAIL,
		password: MOCK_PASSWORD,
		verified: true,
		active: true,
		twoFactor: true,
		mfaRequired: true,
		staff: true
	},
	{
		email: AGREEMENTS_BOTH_EMAIL,
		password: MOCK_PASSWORD,
		verified: true,
		active: true,
		accepted: { terms_of_service: 2, privacy_policy: 7 }
	},
	{
		email: AGREEMENTS_PRIVACY_EMAIL,
		password: MOCK_PASSWORD,
		verified: true,
		active: true,
		accepted: { terms_of_service: 3, privacy_policy: 7 }
	},
	{ email: PASSKEY_EMAIL, password: MOCK_PASSWORD, verified: true, active: true },
	{
		email: WAITING_EMAIL,
		password: MOCK_PASSWORD,
		verified: true,
		active: true,
		signupDetails: {
			birthYear: 1988,
			birthMonth: 3,
			genderDivision: 'womens',
			firstName: 'Odile',
			lastName: 'Varnum',
			city: 'Larchmere',
			region: 'Fennmoor'
		}
	}
];

/**
 * A platform's request to link an account (Log in with OPEN, backend ADR 0115), open in
 * `/link/consent?request={handle}`. Made up, with addresses that reach nobody (RFC 2606). The first
 * account that reads one owns it, as the backend's authorize step would have made it.
 */
export type FixtureLinkRequest = {
	handle: string;
	/** The application's own id, the same on each of its requests. */
	clientId: string;
	application: string;
	owner: components['schemas']['LinkOwnerOut'];
	scopes: components['schemas']['LinkScopeOut'][];
	/** Where an answer sends the browser, before its query. */
	redirectUri: string;
	/** Already over, so it is a 404 from the start. */
	ended?: boolean;
};

const PROFILE_SCOPE = {
	scope: 'profile:read',
	description: 'See your OPEN player ID and the link to your OPEN profile.'
};
const RATINGS_SCOPE = {
	scope: 'ratings:read',
	description: 'See OPEN ratings, yours included, as any partner can.'
};
/** Made-up client ids, in the shape the backend makes: 40 letters and digits. */
const CLIENT_IDS = {
	planner: 'madeUpPaddlePlanner'.padEnd(40, '0'),
	larkspur: 'madeUpLarkspurSignUps'.padEnd(40, '0'),
	longNames: 'madeUpLongNames'.padEnd(40, '0')
} as const;
const PLATFORM_OWNER = { kind: 'platform', organizer: null, name: null } as const;
const LARKSPUR_OWNER = {
	kind: 'organizer',
	organizer: LARKSPUR,
	name: 'Larkspur Paddle League'
} as const;

/** The handles, in the shape the backend makes: 43 characters that are safe in a URL. */
export const LINK_HANDLES = {
	platform: 'made-up_platform-request'.padEnd(43, '0'),
	organizer: 'made-up_organizer-request'.padEnd(43, '0'),
	longNames: 'made-up_long-names-request'.padEnd(43, '0'),
	ended: 'made-up_ended-request'.padEnd(43, '0')
} as const;

export const LINK_REQUESTS: readonly FixtureLinkRequest[] = [
	{
		handle: LINK_HANDLES.platform,
		clientId: CLIENT_IDS.planner,
		application: 'Paddle Planner',
		owner: PLATFORM_OWNER,
		scopes: [PROFILE_SCOPE, RATINGS_SCOPE],
		redirectUri: 'https://planner.example/open/callback'
	},
	{
		handle: LINK_HANDLES.organizer,
		clientId: CLIENT_IDS.larkspur,
		application: 'Larkspur Sign-ups',
		owner: LARKSPUR_OWNER,
		scopes: [PROFILE_SCOPE],
		redirectUri: 'https://larkspur.example/open/callback'
	},
	{
		handle: LINK_HANDLES.longNames,
		clientId: CLIENT_IDS.longNames,
		// Spaces to break at here, and none in the owner: a page must cope with both.
		application:
			'The Brindlequay and Larchmere Combined Evening Ladder and Weekend Round Robin Planner'.padEnd(
				100,
				'r'
			),
		owner: { kind: 'organizer', organizer: THISTLE_BAY, name: 'Thistlebay'.repeat(20) },
		scopes: [PROFILE_SCOPE, RATINGS_SCOPE],
		redirectUri: 'https://long-names.example/open/callback'
	},
	{
		handle: LINK_HANDLES.ended,
		clientId: CLIENT_IDS.planner,
		application: 'Paddle Planner',
		owner: PLATFORM_OWNER,
		scopes: [PROFILE_SCOPE],
		redirectUri: 'https://planner.example/open/callback',
		ended: true
	}
];

/**
 * An app an account linked with Log in with OPEN before the mock started (backend ADR 0117), oldest
 * first. `organizer@example.com` has two, so the Connected apps page has a list to show without a
 * link request: one that was used and one that was not.
 */
export type FixtureLinkedApp = {
	/** Whose it is. */
	email: string;
	app: components['schemas']['LinkedAppOut'];
};

export const LINKED_APPS: readonly FixtureLinkedApp[] = [
	{
		email: ORGANIZER_EMAIL,
		app: {
			application: CLIENT_IDS.planner,
			name: 'Paddle Planner',
			owner: PLATFORM_OWNER,
			scopes: [PROFILE_SCOPE, RATINGS_SCOPE],
			linked_at: '2026-03-14T18:00:00Z',
			last_used_at: '2026-05-02T18:00:00Z'
		}
	},
	{
		email: ORGANIZER_EMAIL,
		app: {
			application: CLIENT_IDS.larkspur,
			name: 'Larkspur Sign-ups',
			owner: LARKSPUR_OWNER,
			scopes: [PROFILE_SCOPE],
			linked_at: '2026-04-20T18:00:00Z',
			last_used_at: null
		}
	}
];

/**
 * A made-up partner application as an organizer's members see it (`OrganizerApplicationOut`, backend
 * ADR 0118). `owner` is the organizer that owns it, or null for a platform's own.
 */
export type FixturePlatform = {
	clientId: string;
	name: string;
	status: components['schemas']['ApplicationStatus'];
	owner: string | null;
};

/** The client IDs an organizer can meet, by a short name. `planner` is approved, for a grant. */
export const PLATFORM_IDS = {
	planner: CLIENT_IDS.planner,
	signUps: CLIENT_IDS.larkspur,
	// Not the one in LINK_REQUESTS: one application has one name.
	longNames: 'madeUpBrindlequayLadder'.padEnd(40, '0'),
	courtBoard: 'madeUpCourtBoard'.padEnd(40, '0'),
	bracketwren: 'madeUpBracketwren'.padEnd(40, '0'),
	quillcourt: 'madeUpQuillcourt'.padEnd(40, '0'),
	oldFen: 'madeUpOldFenScoring'.padEnd(40, '0'),
	dovetail: 'madeUpDovetailDraws'.padEnd(40, '0')
} as const;

export const PLATFORMS: readonly FixturePlatform[] = [
	{ clientId: PLATFORM_IDS.planner, name: 'Paddle Planner', status: 'active', owner: null },
	{
		clientId: PLATFORM_IDS.signUps,
		name: 'Larkspur Sign-ups',
		status: 'active',
		owner: LARKSPUR
	},
	{
		clientId: PLATFORM_IDS.courtBoard,
		name: 'Larkspur Court Board',
		status: 'pending',
		owner: LARKSPUR
	},
	{
		clientId: PLATFORM_IDS.longNames,
		// No space to break at.
		name: 'BrindlequayAndLarchmereEveningLadder'.padEnd(100, 'r'),
		status: 'active',
		owner: THISTLE_BAY
	},
	{ clientId: PLATFORM_IDS.bracketwren, name: 'Bracketwren', status: 'active', owner: null },
	{
		clientId: PLATFORM_IDS.quillcourt,
		name: 'Quillcourt Leagues',
		status: 'suspended',
		owner: null
	},
	{ clientId: PLATFORM_IDS.oldFen, name: 'Old Fen Scoring', status: 'revoked', owner: null },
	// OPEN has not approved it, so it can't be granted.
	{ clientId: PLATFORM_IDS.dovetail, name: 'Dovetail Draws', status: 'pending', owner: null }
];

/** A platform an organizer let act for it (`OrganizerApplicationGrant`). */
export type FixtureApplicationGrant = { organizer: string; clientId: string; grantedAt: string };

/** Larkspur owns `signUps` and granted it as well, so it is in its list twice. */
export const APPLICATION_GRANTS: readonly FixtureApplicationGrant[] = [
	{ organizer: LARKSPUR, clientId: PLATFORM_IDS.signUps, grantedAt: '2026-03-02T18:00:00Z' },
	{ organizer: LARKSPUR, clientId: PLATFORM_IDS.bracketwren, grantedAt: '2026-05-11T18:00:00Z' },
	{ organizer: LARKSPUR, clientId: PLATFORM_IDS.quillcourt, grantedAt: '2026-06-20T18:00:00Z' },
	{ organizer: LARKSPUR, clientId: PLATFORM_IDS.oldFen, grantedAt: '2026-01-15T18:00:00Z' },
	{ organizer: THISTLE_BAY, clientId: PLATFORM_IDS.planner, grantedAt: '2026-07-08T18:00:00Z' }
];

/**
 * A signed-in session on another device, for the signed-in devices page. Made up: the user
 * agents are generic, and the IP addresses are from the documentation ranges (RFC 5737).
 * `ageSeconds` is how long before the mock started it signed in.
 */
export type FixtureSession = {
	email: string;
	id: string;
	userAgent: string;
	ip: string;
	ageSeconds: number;
};

export const OTHER_SESSIONS: readonly FixtureSession[] = [
	{
		email: VERIFIED_EMAIL,
		id: 'mock-session-7f3a9c2e5b1d4f60',
		userAgent:
			'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1',
		ip: '198.51.100.24',
		ageSeconds: 2 * 24 * 3600
	},
	{
		email: VERIFIED_EMAIL,
		id: 'mock-session-0c8e4b7a1f9d2e35',
		userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:133.0) Gecko/20100101 Firefox/133.0',
		ip: '203.0.113.71',
		ageSeconds: 5 * 3600
	},
	{
		email: TWO_FACTOR_EMAIL,
		id: 'mock-session-5d2b8f1e7a3c9046',
		userAgent:
			'Mozilla/5.0 (Linux; Android 15; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36',
		ip: '192.0.2.15',
		ageSeconds: 3 * 24 * 3600
	}
];

/**
 * A made-up in-app notification (backend ADR 0075). `match` is the 11 random characters of a
 * match in `MATCHES`, or null for `data_export_ready`. `ageSeconds` is how long before the mock
 * started it was made, and `read` whether it was read by then.
 */
export type FixtureNotification = {
	email: string;
	handle: string;
	kind: components['schemas']['NotificationKind'];
	match: string | null;
	ageSeconds: number;
	read: boolean;
};

/**
 * `player@example.com`'s notifications, newest first: three unread (a match to confirm, a
 * dispute, a hold to vouch for), then three read. The other accounts have none.
 */
export const NOTIFICATIONS: readonly FixtureNotification[] = [
	{
		email: VERIFIED_EMAIL,
		handle: 'mock-notice-6',
		kind: 'match_confirmation_requested',
		match: '7QK2H9WD3NF',
		ageSeconds: 12 * 60,
		read: false
	},
	{
		email: VERIFIED_EMAIL,
		handle: 'mock-notice-5',
		kind: 'match_disputed',
		match: 'R5GK9WBD2XF',
		ageSeconds: 2 * 3600,
		read: false
	},
	{
		email: VERIFIED_EMAIL,
		handle: 'mock-notice-4',
		kind: 'match_held',
		match: 'H2ZA6TQN4CJ',
		ageSeconds: 26 * 3600,
		read: false
	},
	{
		email: VERIFIED_EMAIL,
		handle: 'mock-notice-3',
		kind: 'data_export_ready',
		match: null,
		ageSeconds: 4 * 24 * 3600,
		read: true
	},
	{
		email: VERIFIED_EMAIL,
		handle: 'mock-notice-2',
		kind: 'match_recorded',
		match: 'D9PW5KXE7RM',
		ageSeconds: 7 * 24 * 3600,
		read: true
	},
	{
		email: VERIFIED_EMAIL,
		handle: 'mock-notice-1',
		kind: 'match_confirmation_requested',
		match: '3FTB8ZRMK6P',
		ageSeconds: 10 * 24 * 3600,
		read: true
	}
];

export type FixtureDecision = { player: PlayerKey; decision: 'confirm' | 'dispute' | 'withdraw' };

/**
 * What the ratings said just before a match, from Tamsin's team's side: her team's chance to win,
 * and each team's rating (in doubles, the mean of its two players'). Made-up numbers.
 */
export type FixturePrediction = {
	/** 0 to 1, or null when the engine gave none. */
	winChance: number | null;
	ownRating: number;
	opponentRating: number;
};

export type FixtureMatch = {
	/** The 11 random characters of the code. */
	random: string;
	status: 'pending' | 'confirmed' | 'disputed' | 'voided';
	format: 'singles' | 'doubles';
	playedOn: string;
	gameTarget: 11 | 15 | 21;
	scoringType: 'side_out' | 'rally';
	teamA: readonly PlayerKey[];
	teamB: readonly PlayerKey[];
	games: readonly (readonly [number, number])[];
	/** Null for a match an app sent. */
	submittedBy: PlayerKey | null;
	decisions: readonly FixtureDecision[];
	/** For a disputed match: its status before the dispute, which a withdraw goes back to. */
	disputedFrom?: 'pending' | 'confirmed';
	/** For a held match: who has vouched for it so far (see `MockHold`). */
	hold?: FixtureHold;
	/** The code of the Event (in `EVENTS`) the match was recorded under. Its Club comes with it. */
	event?: string;
	/** The code of the Club (in `CLUBS`) of a match with no Event, a legacy Club-only match. */
	club?: string;
	/** The name of the app that sent a match with no Event. */
	sentByApp?: string;
	/**
	 * The change the match made to Tamsin's rating, as `rating_change` sends it. Only for a counted
	 * match she played in. Made-up numbers, as the backend's engine would send them.
	 */
	ratingDelta?: number;
	/**
	 * The share of the match's points the ratings predicted for Tamsin's team, 0 to 1. Only for a
	 * counted match she played in. Made-up numbers, as the backend's engine would send them.
	 */
	expectedShare?: number;
	/** Only for a counted match she played in. Without it, nothing compares the match. */
	prediction?: FixturePrediction;
	/** The same as `ratingDelta` for the other players in the match: each has their own, or none. */
	otherRatingDeltas?: Partial<Record<PlayerKey, number>>;
};

/**
 * A possible duplicate hold. The other match of the hold is not a fixture: no screen may show it.
 * `vouched` lists the teams of this match with a player who vouched, and `otherVouched` says
 * whether the other match was vouched for at its own level.
 */
export type FixtureHold = { vouched: readonly ('A' | 'B')[]; otherVouched: boolean };

const dec = (
	player: PlayerKey,
	decision: FixtureDecision['decision'] = 'confirm'
): FixtureDecision => ({
	player,
	decision
});

/** Codes for the filler matches: valid and stable, from a counter. */
function fillerRandom(n: number): string {
	let rest = n;
	let tail = '';
	for (let i = 0; i < 8; i++) {
		tail = ALPHABET[rest % ALPHABET.length] + tail;
		rest = Math.floor(rest / ALPHABET.length);
	}
	return `ZZZ${tail}`;
}

type Short = {
	on: string;
	games: readonly (readonly [number, number])[];
	status?: FixtureMatch['status'];
	target?: 11 | 15 | 21;
	scoring?: 'side_out' | 'rally';
	/** Singles opponent, or the doubles pair when `partner` is set. */
	opp: readonly PlayerKey[];
	partner?: PlayerKey;
	/** The name of the app that sent it. */
	app?: string;
	/** The share of points predicted for Tamsin's team (`FixtureMatch.expectedShare`). */
	expected?: number;
	/** `FixtureMatch.prediction`: her team's chance, its rating and the other team's. */
	before?: readonly [winChance: number, ownRating: number, opponentRating: number];
	/** The changes to other players' ratings (`FixtureMatch.otherRatingDeltas`). */
	deltas?: FixtureMatch['otherRatingDeltas'];
};

/** A made-up app that sent one of the older matches, with no Event. */
export const SENDING_APP = 'Marigold Match Desk';

/** Older matches that fill the history, so it takes more than one page. Newest first. */
const OLDER: readonly Short[] = [
	{
		on: '2026-10-22',
		expected: 0.572,
		before: [0.742, 3.28, 3.08],
		opp: ['oren'],
		games: [
			[11, 6],
			[9, 11],
			[11, 8]
		]
	},
	{
		on: '2026-10-20',
		expected: 0.541,
		before: [0.631, 3.32, 3.17],
		opp: ['bea', 'kit'],
		partner: 'rosa',
		games: [
			[11, 9],
			[11, 7]
		],
		app: SENDING_APP
	},
	{
		on: '2026-10-18',
		expected: 0.447,
		before: [0.288, 3.27, 3.42],
		opp: ['idris'],
		games: [
			[7, 11],
			[8, 11]
		]
	},
	{
		on: '2026-10-15',
		expected: 0.602,
		before: [0.822, 3.6, 3.32],
		opp: ['rosa', 'idris'],
		partner: 'oren',
		games: [
			[11, 4],
			[11, 6]
		],
		deltas: { oren: 0.004 }
	},
	{
		on: '2026-10-13',
		expected: 0.551,
		before: [0.665, 3.26, 3.14],
		opp: ['kit'],
		games: [[15, 13]],
		target: 15,
		scoring: 'rally'
	},
	{
		on: '2026-10-11',
		expected: 0.534,
		before: [0.604, 3.25, 3.17],
		opp: ['bea'],
		games: [
			[11, 8],
			[6, 11],
			[11, 9]
		]
	},
	{
		on: '2026-10-09',
		expected: 0.548,
		before: [0.68, 3.44, 3.31],
		opp: ['oren', 'nell'],
		partner: 'bea',
		games: [
			[9, 11],
			[11, 5],
			[8, 11]
		],
		deltas: { oren: 0 }
	},
	{
		on: '2026-10-07',
		expected: 0.781,
		before: [0.974, 3.24, 2.45],
		opp: ['rosa'],
		games: [[11, 2]]
	},
	{
		// Counted, with no prediction to compare it with.
		on: '2026-10-05',
		opp: ['idris', 'kit'],
		partner: 'nell',
		games: [
			[12, 10],
			[11, 8]
		]
	},
	{
		on: '2026-10-03',
		opp: ['oren'],
		games: [
			[11, 9],
			[9, 11],
			[7, 11]
		],
		status: 'disputed'
	},
	{
		on: '2026-10-01',
		expected: 0.553,
		before: [0.658, 3.38, 3.25],
		opp: ['bea', 'rosa'],
		partner: 'kit',
		games: [[21, 17]],
		target: 21,
		scoring: 'rally'
	},
	{
		on: '2026-09-28',
		expected: 0.602,
		before: [0.813, 3.22, 2.94],
		opp: ['idris'],
		games: [
			[11, 9],
			[11, 7]
		]
	},
	{
		on: '2026-09-26',
		expected: 0.575,
		before: [0.75, 3.21, 3.01],
		opp: ['nell'],
		games: [
			[8, 11],
			[11, 6],
			[11, 4]
		]
	},
	{
		on: '2026-09-23',
		opp: ['kit', 'oren'],
		partner: 'rosa',
		games: [
			[11, 6],
			[11, 8]
		],
		status: 'voided'
	},
	{
		on: '2026-09-20',
		expected: 0.655,
		before: [0.893, 3.19, 2.81],
		opp: ['bea'],
		games: [
			[11, 5],
			[11, 9]
		]
	},
	{
		on: '2026-09-17',
		expected: 0.571,
		before: [0.741, 3.6, 3.38],
		opp: ['rosa', 'idris'],
		partner: 'oren',
		games: [
			[11, 13],
			[11, 9],
			[11, 7]
		]
	}
];

function fromShort(short: Short, index: number): FixtureMatch {
	const doubles = short.partner !== undefined;
	const status = short.status ?? 'confirmed';
	const teamA: PlayerKey[] = doubles ? ['tamsin', short.partner as PlayerKey] : ['tamsin'];
	const teamB = [...short.opp];
	const decisions: FixtureDecision[] =
		status === 'confirmed'
			? [dec('tamsin'), dec(teamB[0])]
			: status === 'disputed'
				? // Tamsin's own open dispute, so she can withdraw it. It was pending before.
					[dec('tamsin', 'dispute')]
				: [];
	return {
		random: fillerRandom(index + 1),
		status,
		format: doubles ? 'doubles' : 'singles',
		playedOn: short.on,
		gameTarget: short.target ?? 11,
		scoringType: short.scoring ?? 'side_out',
		teamA,
		teamB,
		games: short.games,
		submittedBy: short.app === undefined ? 'tamsin' : null,
		decisions,
		...(short.app === undefined ? {} : { sentByApp: short.app }),
		...(short.expected === undefined ? {} : { expectedShare: short.expected }),
		...(short.before === undefined
			? {}
			: {
					prediction: {
						winChance: short.before[0],
						ownRating: short.before[1],
						opponentRating: short.before[2]
					}
				}),
		...(short.deltas === undefined ? {} : { otherRatingDeltas: short.deltas })
	};
}

/** The 25 confirmed singles matches of `MANY_MATCHES_PLAYERS`, newest first. */
const MANY_MATCHES: readonly FixtureMatch[] = Array.from({ length: 25 }, (_, index) => ({
	random: fillerRandom(101 + index),
	status: 'confirmed',
	format: 'singles',
	playedOn: `2026-08-${String(25 - index).padStart(2, '0')}`,
	gameTarget: 11,
	scoringType: 'side_out',
	teamA: ['perrin'],
	teamB: ['odalys'],
	games: [index % 3 === 0 ? [7, 11] : [11, 6]],
	submittedBy: 'perrin',
	decisions: [dec('perrin'), dec('odalys')]
}));

/** The made-up Event match: Larkspur Winter League, at Juniper Court Club. Disputed. */
export const EVENT_MATCH = 'W6RT3MXC8KH';
/** A made-up confirmed match under an Event (Larkspur Winter League), which counts toward Tamsin's rating. */
export const COUNTED_EVENT_MATCH = 'F7JC2VWA9HM';
/** The made-up Club-only match: Marshwalk Racquet Club, with no Event. Disputed. */
export const CLUB_MATCH = 'J8VB2NQF5TD';

/**
 * Tamsin's matches, newest first: three waiting on someone, then a mix of the other
 * statuses, then the older ones. Plus matches between other players.
 */
export const MATCHES: readonly FixtureMatch[] = [
	{
		// Waiting on you: the other side recorded it and confirmed.
		random: '7QK2H9WD3NF',
		status: 'pending',
		format: 'doubles',
		playedOn: '2026-11-14',
		gameTarget: 11,
		scoringType: 'side_out',
		teamA: ['tamsin', 'oren'],
		teamB: ['bea', 'kit'],
		games: [
			[11, 7],
			[9, 11],
			[11, 4]
		],
		submittedBy: 'bea',
		decisions: [dec('bea')]
	},
	{
		// Waiting on you, singles.
		random: '3FTB8ZRMK6P',
		status: 'pending',
		format: 'singles',
		playedOn: '2026-11-12',
		gameTarget: 11,
		scoringType: 'side_out',
		teamA: ['tamsin'],
		teamB: ['rosa'],
		games: [
			[8, 11],
			[11, 6],
			[12, 10]
		],
		submittedBy: 'rosa',
		decisions: [dec('rosa')]
	},
	{
		// Waiting on the other side: you already confirmed.
		random: 'X4NC2GHJ9VQ',
		status: 'pending',
		format: 'doubles',
		playedOn: '2026-11-10',
		gameTarget: 11,
		scoringType: 'side_out',
		teamA: ['tamsin', 'nell'],
		teamB: ['saul', 'idris'],
		games: [
			[11, 13],
			[7, 11]
		],
		submittedBy: 'tamsin',
		decisions: [dec('tamsin')]
	},
	{
		random: 'D9PW5KXE7RM',
		status: 'confirmed',
		format: 'doubles',
		playedOn: '2026-11-08',
		gameTarget: 15,
		scoringType: 'rally',
		teamA: ['tamsin', 'nell'],
		teamB: ['idris', 'saul'],
		games: [[13, 15]],
		submittedBy: 'tamsin',
		decisions: [dec('tamsin'), dec('idris')],
		expectedShare: 0.521,
		prediction: { winChance: 0.574, ownRating: 3.3, opponentRating: 3.24 },
		ratingDelta: -0.03
	},
	{
		random: 'H2ZA6TQN4CJ',
		status: 'confirmed',
		format: 'doubles',
		playedOn: '2026-11-07',
		gameTarget: 11,
		scoringType: 'side_out',
		teamA: ['tamsin', 'oren'],
		teamB: ['rosa', 'idris'],
		games: [
			[11, 5],
			[11, 8]
		],
		submittedBy: 'oren',
		decisions: [dec('oren'), dec('rosa')],
		// On hold. Rosa's team and the other match have vouched, so Tamsin's vouch ends the hold.
		hold: { vouched: ['B'], otherVouched: true }
	},
	{
		// An Event match, recorded under Larkspur Winter League. It has an Event, so Tamsin can't
		// correct it. Nell disputed it, so the Disputed popover says the event's organizer can
		// settle it.
		random: EVENT_MATCH,
		status: 'disputed',
		format: 'doubles',
		playedOn: '2026-11-04',
		gameTarget: 11,
		scoringType: 'side_out',
		teamA: ['tamsin', 'rosa'],
		teamB: ['oren', 'nell'],
		games: [
			[11, 5],
			[11, 8]
		],
		submittedBy: 'oren',
		decisions: [dec('oren'), dec('nell', 'dispute')],
		event: 'E-SEED-0001'
	},
	{
		// Disputed, with the inactive player on the other side. Tamsin disputed and then withdrew,
		// so her decision is withdraw while Bea's dispute keeps the match disputed.
		random: 'R5GK9WBD2XF',
		status: 'disputed',
		format: 'doubles',
		playedOn: '2026-11-03',
		gameTarget: 11,
		scoringType: 'side_out',
		teamA: ['tamsin', 'kit'],
		teamB: ['bea', 'saul'],
		games: [
			[11, 9],
			[6, 11],
			[11, 13]
		],
		submittedBy: 'kit',
		decisions: [
			dec('kit'),
			dec('tamsin', 'dispute'),
			dec('tamsin', 'withdraw'),
			dec('bea', 'dispute')
		]
	},
	{
		// A legacy Club-only match at Marshwalk Racquet Club, with no Event. It has a Club, so its
		// players can't correct it. Idris disputed it, and only a withdraw by Idris ends that.
		random: CLUB_MATCH,
		status: 'disputed',
		format: 'singles',
		playedOn: '2026-11-02',
		gameTarget: 11,
		scoringType: 'side_out',
		teamA: ['tamsin'],
		teamB: ['idris'],
		games: [
			[11, 9],
			[11, 7]
		],
		submittedBy: 'tamsin',
		decisions: [dec('tamsin'), dec('idris', 'dispute')],
		club: UNGRANTED_CLUB
	},
	{
		random: '6YEM3HNV8QT',
		status: 'confirmed',
		format: 'singles',
		playedOn: '2026-11-01',
		gameTarget: 11,
		scoringType: 'side_out',
		teamA: ['tamsin'],
		teamB: ['saul'],
		games: [[11, 3]],
		submittedBy: 'tamsin',
		decisions: [dec('tamsin'), dec('saul')],
		// On hold. Tamsin vouched already, so it waits on the other side.
		hold: { vouched: ['A'], otherVouched: false }
	},
	{
		random: 'B8TS4PCX1JW',
		status: 'voided',
		format: 'doubles',
		playedOn: '2026-10-30',
		gameTarget: 11,
		scoringType: 'side_out',
		teamA: ['tamsin', 'bea'],
		teamB: ['kit', 'oren'],
		games: [
			[11, 6],
			[11, 9]
		],
		submittedBy: 'tamsin',
		decisions: []
	},
	{
		random: 'N3QH7DFR5KZ',
		status: 'confirmed',
		format: 'doubles',
		playedOn: '2026-10-27',
		gameTarget: 21,
		scoringType: 'rally',
		teamA: ['tamsin', 'bea'],
		teamB: ['oren', 'nell'],
		games: [[21, 19]],
		submittedBy: 'bea',
		decisions: [dec('bea'), dec('oren')],
		expectedShare: 0.463,
		prediction: { winChance: 0.314, ownRating: 3.23, opponentRating: 3.55 },
		ratingDelta: 0.04,
		otherRatingDeltas: { oren: -0.02 }
	},
	{
		random: COUNTED_EVENT_MATCH,
		status: 'confirmed',
		format: 'doubles',
		playedOn: '2026-10-25',
		gameTarget: 11,
		scoringType: 'side_out',
		teamA: ['rosa', 'tamsin'],
		teamB: ['idris', 'kit'],
		games: [
			[4, 11],
			[11, 7],
			[11, 9]
		],
		submittedBy: 'rosa',
		decisions: [dec('rosa'), dec('idris')],
		// A confirmed match under an Event, so rows show the Event name.
		event: 'E-SEED-0001',
		expectedShare: 0.462,
		prediction: { winChance: 0.342, ownRating: 3.29, opponentRating: 3.48 },
		ratingDelta: 0.02
	},
	...OLDER.map(fromShort),
	// Between other players. Tamsin is not in them, so she cannot confirm or dispute.
	{
		random: 'C4VD8RME2TX',
		status: 'confirmed',
		format: 'singles',
		playedOn: '2026-11-09',
		gameTarget: 11,
		scoringType: 'side_out',
		teamA: ['oren'],
		teamB: ['bea'],
		games: [
			[11, 8],
			[11, 5]
		],
		submittedBy: 'oren',
		decisions: [dec('oren'), dec('bea')],
		otherRatingDeltas: { oren: 0.03 }
	},
	{
		random: 'K9SA3WGP7DB',
		status: 'confirmed',
		format: 'singles',
		playedOn: '2026-11-05',
		gameTarget: 11,
		scoringType: 'side_out',
		teamA: ['rosa'],
		teamB: ['idris'],
		games: [
			[7, 11],
			[11, 9],
			[11, 6]
		],
		submittedBy: 'rosa',
		decisions: [dec('rosa'), dec('idris')]
	},
	{
		random: 'Q2HN6YCJ4VR',
		status: 'pending',
		format: 'singles',
		playedOn: '2026-11-13',
		gameTarget: 11,
		scoringType: 'side_out',
		teamA: ['kit'],
		teamB: ['oren'],
		games: [
			[11, 4],
			[11, 7]
		],
		submittedBy: 'kit',
		decisions: [dec('kit')]
	},
	...MANY_MATCHES
];

/**
 * What would bring a rating to Reliable, as the engine estimates it: nothing for an established
 * rating, and made-up counts otherwise.
 */
function reliabilityPath(established: boolean, measuredAt: string): RatingOut['reliability_path'] {
	return {
		target: 60,
		matches_needed_new_contacts: established ? 0 : 8,
		matches_needed_same_contacts: established ? 0 : 15,
		verified_matches_needed: established ? 0 : 3,
		connectivity_capped: false,
		assumed_match: {
			match_type: 'league',
			best_of: 3,
			games_played: 3,
			game_target: 11,
			effective_weight: 1.116,
			played_on: measuredAt.slice(0, 10)
		},
		engine_version: '1.0.0'
	};
}

/**
 * A made-up demonstration rating in `format`. Reliability is 0 to 100, as the backend sends it.
 * `official` and `reliability_level` follow from the format and the other fields.
 */
function demo(
	format: RatingFormat,
	rating: number,
	reliability: number,
	updatedAt: string,
	matchesPlayed: number,
	lastPlayed: string,
	more: Partial<Pick<RatingOut, 'established' | 'provisional'>> = {}
): RatingOut {
	const base = {
		rating,
		reliability,
		provisional: false,
		established: true,
		spec_version: '1.0.0rc1',
		demonstration: true as const,
		updated_at: updatedAt,
		matches_played: matchesPlayed,
		last_played: lastPlayed,
		...more
	};
	return {
		...base,
		...ratingLabels(format, base),
		reliability_path: reliabilityPath(base.established, updatedAt)
	};
}

/**
 * Demonstration ratings by format: made-up numbers, always labelled as a demonstration. A player
 * left out has no ratings yet.
 */
export const RATINGS: Partial<Record<PlayerKey, RatingsByFormat>> = {
	tamsin: {
		// Every doubles match counts toward overall Doubles too, as the backend does, so her 213
		// doubles matches in `STATS` give her a Doubles rating next to the mixed and women's ones.
		// None is provisional: the newest change in each is the recount of 2026-11-17T21:00Z. Her
		// Doubles is established too, so the rating lookup may send its percentile.
		doubles: demo('doubles', 3.41, 66, '2026-11-17T21:00:00Z', 213, '2026-11-16'),
		mixed_doubles: demo('mixed_doubles', 3.42, 65, '2026-11-17T21:00:00Z', 212, '2026-11-02'),
		doubles_women: demo('doubles_women', 3.31, 40, '2026-11-17T21:00:00Z', 1, '2026-11-16', {
			established: false
		})
	},
	// Overall doubles too, so his profile, which shows only Singles and Doubles, has a tile.
	oren: {
		singles: demo('singles', 3.62, 80, '2026-11-17T09:00:00Z', 14, '2026-11-12'),
		doubles: demo('doubles', 3.79, 88, '2026-11-17T09:00:00Z', 48, '2026-11-17'),
		doubles_men: demo('doubles_men', 3.84, 91, '2026-11-17T09:00:00Z', 48, '2026-11-17')
	},
	bea: { singles: demo('singles', 3.05, 72, '2026-11-15T09:00:00Z', 31, '2026-11-15') }
};

/**
 * Percentiles the rating lookup sends (`LookupRatingOut.percentile`): fixed made-up numbers, never
 * worked out from other players. Only Tamsin's Doubles has one, so her own Insights page has
 * the bar in Where you stand (frontend#366). Her age group and division there don't need it
 * (frontend#1001). Every other rating's percentile is null, as the backend sends it
 * for a pool with too few ranked players.
 */
export const PERCENTILES: Partial<
	Record<PlayerKey, Partial<Record<'singles' | 'doubles', number>>>
> = { tamsin: { doubles: 64 } };

type RatingHistoryItemOut = components['schemas']['RatingHistoryItemOut'];

/**
 * A made-up change to a demonstration rating. A live update names its match and its change
 * (`delta`); a recount or a removal names neither. `official` and `reliability_level` follow from
 * the format and the other fields.
 */
function change(
	rating_format: RatingHistoryItemOut['rating_format'],
	kind: RatingHistoryItemOut['kind'],
	rating: number,
	reliability: number,
	recorded_at: string,
	more: Partial<Pick<RatingHistoryItemOut, 'established' | 'provisional' | 'match' | 'delta'>> = {}
): RatingHistoryItemOut {
	const base = {
		rating_format,
		kind,
		rating,
		reliability,
		provisional: false,
		established: true,
		spec_version: '1.0.0rc1',
		demonstration: true as const,
		recorded_at,
		match: null,
		delta: null,
		...more
	};
	return { ...base, ...ratingLabels(rating_format, base) };
}

/**
 * Rating history by player, newest first, as `list_player_rating_history` sends it: made-up
 * numbers. The newest change in each format matches `RATINGS`. A recount replays the whole
 * ledger, as the backend's does, so it writes a row at the same moment for every format the player
 * is rated in, and a rating whose newest change is a recount is not provisional. Tamsin's has more
 * than one page, with recounts (`replay`) and a singles rating a recount took away (`removed`, with
 * the numbers removed). Each of her live updates names the match that made it: one of her confirmed matches in
 * `MATCHES`, not held, of the change's format and played no later than the change was recorded.
 * A mixed, men's or women's doubles match also counts toward overall Doubles in the backend, so
 * her Doubles live updates name her doubles matches of any kind, her mixed ones included. Her
 * mixed doubles matches are with Oren against Rosa and Idris. Her singles are against Nell and
 * Oren, whose ratings every signed-in player sees (backend ADR 0097). A player left out has no
 * history yet.
 */
export const RATING_HISTORY: Partial<Record<PlayerKey, readonly RatingHistoryItemOut[]>> = {
	tamsin: [
		// A recount after her last matches kept the same numbers in every format she is rated in,
		// so none of her ratings is provisional, and the rating lookup may send her Doubles
		// percentile.
		change('doubles', 'replay', 3.41, 66, '2026-11-17T21:00:00Z'),
		change('mixed_doubles', 'replay', 3.42, 65, '2026-11-17T21:00:00Z'),
		change('doubles_women', 'replay', 3.31, 40, '2026-11-17T21:00:00Z', { established: false }),
		change('mixed_doubles', 'live_update', 3.42, 65, '2026-11-17T09:00:00Z', {
			provisional: true,
			match: buildCode('match', fillerRandom(4)),
			delta: 0.04
		}),
		change('doubles', 'live_update', 3.41, 66, '2026-11-17T09:00:00Z', {
			provisional: true,
			match: buildCode('match', fillerRandom(4)),
			delta: 0.04
		}),
		change('doubles_women', 'replay', 3.31, 40, '2026-11-16T09:00:00Z', {
			established: false
		}),
		change('doubles', 'replay', 3.37, 62, '2026-11-16T09:00:00Z'),
		change('singles', 'removed', 2.95, 12, '2026-11-16T09:00:00Z', { established: false }),
		change('mixed_doubles', 'replay', 3.38, 60, '2026-11-16T09:00:00Z'),
		change('mixed_doubles', 'live_update', 3.4, 58, '2026-11-14T09:00:00Z', {
			provisional: true,
			match: buildCode('match', fillerRandom(16)),
			delta: 0.05
		}),
		change('doubles', 'live_update', 3.35, 59, '2026-11-14T09:00:00Z', {
			provisional: true,
			match: buildCode('match', fillerRandom(16)),
			delta: 0.02
		}),
		change('doubles', 'live_update', 3.33, 56, '2026-11-11T09:00:00Z', {
			provisional: true,
			match: buildCode('match', 'N3QH7DFR5KZ'),
			delta: 0.03
		}),
		change('doubles', 'live_update', 3.3, 54, '2026-11-10T09:00:00Z', {
			provisional: true,
			match: buildCode('match', 'D9PW5KXE7RM'),
			delta: -0.03
		}),
		change('singles', 'live_update', 2.95, 12, '2026-11-09T09:00:00Z', {
			established: false,
			provisional: true,
			match: buildCode('match', fillerRandom(1)),
			delta: -0.05
		}),
		change('singles', 'live_update', 3.0, 8, '2026-11-07T09:00:00Z', {
			established: false,
			provisional: true,
			match: buildCode('match', fillerRandom(13)),
			delta: 0.04
		})
	],
	oren: [
		change('singles', 'replay', 3.62, 80, '2026-11-17T09:00:00Z'),
		change('doubles', 'replay', 3.79, 88, '2026-11-17T09:00:00Z'),
		change('doubles_men', 'replay', 3.84, 91, '2026-11-17T09:00:00Z')
	],
	bea: [change('singles', 'replay', 3.05, 72, '2026-11-15T09:00:00Z')]
};

type FormatStatsOut = components['schemas']['FormatStatsOut'];
/** A player's stats keyed by format, as `PlayerStatsOut.stats`. */
export type StatsByFormat = components['schemas']['PlayerStatsOut']['stats'];
type Average = readonly [rating: number, reliability: number] | null;

/**
 * Made-up stats in one format. The mock stands in for the backend here, so it works out the
 * per-game means and the share of points from the made-up sums, as the backend does.
 */
function stats(
	[played, wins, losses]: readonly [number, number, number],
	[games, won, lost]: readonly [number, number, number],
	partner: Average = null,
	opponent: Average = null
): FormatStatsOut {
	return {
		matches_played: played,
		wins,
		losses,
		games_played: games,
		points_won: won,
		points_lost: lost,
		average_points_won_per_game: games > 0 ? won / games : null,
		average_points_lost_per_game: games > 0 ? lost / games : null,
		points_won_percentage: won + lost > 0 ? (100 * won) / (won + lost) : null,
		average_partner_rating: partner?.[0] ?? null,
		average_partner_reliability: partner?.[1] ?? null,
		average_opponent_rating: opponent?.[0] ?? null,
		average_opponent_reliability: opponent?.[1] ?? null,
		demonstration: true
	};
}

/**
 * Stats by player, from counted matches only: made-up numbers. A doubles match counts under its
 * own format and under overall doubles. Tamsin has one tied mixed doubles match, so her wins and
 * losses add up to one less than played. No partner rating counts in her women's doubles, so that
 * mean is null, and singles never has one. Her singles are the 8 that count in `MATCHES`, so Stats
 * and How you play agree there. A player left out has no counted match yet.
 */
export const STATS: Partial<Record<PlayerKey, StatsByFormat>> = {
	tamsin: {
		doubles: stats([213, 122, 90], [431, 4052, 3810], [3.58, 74], [3.37, 68]),
		mixed_doubles: stats([212, 121, 90], [429, 4031, 3794], [3.6, 75], [3.37, 68]),
		doubles_women: stats([1, 1, 0], [2, 21, 16], null, [3.12, 41]),
		singles: stats([8, 7, 1], [17, 174, 141])
	},
	oren: {
		singles: stats([14, 8, 6], [30, 310, 285]),
		doubles: stats([48, 30, 18], [101, 1012, 911], [3.42, 66], [3.71, 80]),
		doubles_men: stats([48, 30, 18], [101, 1012, 911], [3.42, 66], [3.71, 80])
	},
	bea: { singles: stats([31, 17, 14], [70, 702, 688]) },
	nell: { singles: stats([9, 4, 5], [20, 198, 207]) }
};

/** One made-up rating on the rankings, as `RankingEntryOut` carries it. */
export type FixtureRankingRating = {
	rating: number;
	reliability: number;
	provisional: boolean;
};

/**
 * A made-up player seeded for the rankings. The store holds each one as a player with an active
 * account (`accountEmail`) and the ratings `rankingRatings` gives, so the rankings list them with
 * the fixture players above, and their profile pages open with the same rating and reliability.
 */
export type FixtureRankingPlayer = {
	code: string;
	displayName: string;
	/** An active account, so the player is listed. Nobody uses it to sign in. */
	accountEmail: string;
	birthYear: number;
	birthMonth: number;
	/** Empty when the player shows no place, so they appear only everywhere. */
	city: string;
	region: string;
	singles?: FixtureRankingRating;
	doubles?: FixtureRankingRating;
};

/** The date the mock rankings were last replayed as of. */
export const RANKING_AS_OF = '2026-12-02';

// Invented names, combined by a counter so each pair is new.
const RANKING_FIRST = [
	'Wren',
	'Juniper',
	'Calder',
	'Odalys',
	'Thorne',
	'Marisol',
	'Beck',
	'Ines',
	'Larkin',
	'Saoirse',
	'Emrys',
	'Talia'
];
const RANKING_LAST = [
	'Hollis',
	'Ashgrove',
	'Merrow',
	'Penhallow',
	'Quist',
	'Ravel',
	'Starling',
	'Tolley',
	'Ventry',
	'Wyncote',
	'Yarrow',
	'Brackwell'
];

/** Valid, stable player codes for the ranking players, from a counter. */
function rankingRandom(n: number): string {
	let rest = n;
	let tail = '';
	for (let i = 0; i < 5; i++) {
		tail = ALPHABET[rest % ALPHABET.length] + tail;
		rest = Math.floor(rest / ALPHABET.length);
	}
	return `RK${tail}`;
}

/** Where a ranking player plays: Quenmarch, Ostrevain, Velmoor, or nowhere shown. */
function rankingPlace(n: number): readonly [city: string, region: string] {
	switch (n % 5) {
		case 0:
			return ['Harrowmere', 'Quenmarch'];
		case 1:
			return ['Plinthaven', 'Ostrevain'];
		case 2:
			return ['Lindcroft', 'Velmoor'];
		default:
			return ['', ''];
	}
}

const to2 = (value: number) => Math.round(value * 100) / 100;

/**
 * 108 made-up players with a Doubles rating, so with the fixture players Doubles runs past the
 * depth of 100, and the first 6 with a Singles rating too. Every ninth rating equals the one
 * before it (a shared rank), and every seventh is provisional. One name is long, to wrap on a
 * phone. Quenmarch has more than enough players; its city Zorvale has only the two fixture
 * players, too few to rank.
 */
export const RANKING_PLAYERS: readonly FixtureRankingPlayer[] = Array.from(
	{ length: 108 },
	(_, n) => {
		const [city, region] = rankingPlace(n);
		const base = to2(5.6 - n * 0.022);
		const rating = n % 9 === 4 ? to2(5.6 - (n - 1) * 0.022) : base;
		const doubles: FixtureRankingRating = {
			rating,
			reliability: 15 + ((n * 13) % 80),
			provisional: n % 7 === 3
		};
		const displayName =
			n === 7
				? 'Maximiliana Featherstonehaugh-Abernathy-Wyndham'
				: `${RANKING_FIRST[n % 12]} ${RANKING_LAST[(n * 5 + Math.floor(n / 12)) % 12]}`;
		return {
			code: buildCode('player', rankingRandom(n)),
			displayName,
			accountEmail: `ranking-${n}@example.com`,
			// Adults, born 1960 to 2001, so the age rules never hide one.
			birthYear: 1960 + (n % 42),
			birthMonth: 1 + (n % 12),
			city,
			region,
			doubles,
			...(n < 6
				? {
						singles: {
							rating: to2(4.1 - n * 0.15),
							reliability: 50 + n * 7,
							provisional: n === 2
						}
					}
				: {})
		};
	}
);

/** The date and time the mock ranking players' ratings were last updated. */
const RANKING_UPDATED_AT = '2026-12-02T09:00:00Z';

function rankingRating(
	format: 'singles' | 'doubles',
	n: number,
	rating: FixtureRankingRating
): RatingOut {
	return demo(
		format,
		rating.rating,
		rating.reliability,
		RANKING_UPDATED_AT,
		12 + (n % 40),
		'2026-11-28',
		{
			provisional: rating.provisional
		}
	);
}

/**
 * A ranking player's current ratings, as `get_player_ratings` sends them: the same rating,
 * reliability and provisional flag the rankings show, established.
 */
export function rankingRatings(player: FixtureRankingPlayer): RatingsByFormat {
	const n = RANKING_PLAYERS.indexOf(player);
	return {
		...(player.doubles ? { doubles: rankingRating('doubles', n, player.doubles) } : {}),
		...(player.singles ? { singles: rankingRating('singles', n, player.singles) } : {})
	};
}

const PLACE_FIRST = ['Zebedee', 'Ysolde', 'Quorra', 'Ulric', 'Vashti', 'Xanthe'];
const PLACE_LAST = ['Umberfield', 'Yewdale', 'Vexford', 'Zellwood'];

/**
 * 24 made-up players of one made-up region, Larkenfell, for a search by place: more than its page
 * of 20. Four live in Tallowmere and the rest in Eddlewick. They are in player search, unlike the
 * ranking players, so their names start as no other fixture player's does. They are in no ranking.
 * Every sixth has no rating.
 */
export const PLACE_PLAYERS: readonly FixtureRankingPlayer[] = Array.from({ length: 24 }, (_, n) => {
	const displayName = `${PLACE_FIRST[n % 6]} ${PLACE_LAST[Math.floor(n / 6)]}`;
	return {
		// After the ranking players' codes, which come from the same counter.
		code: buildCode('player', rankingRandom(1000 + n)),
		displayName,
		accountEmail: `place-${n}@example.com`,
		birthYear: 1965 + n,
		birthMonth: 1 + (n % 12),
		city: n % 6 === 0 ? 'Tallowmere' : 'Eddlewick',
		region: 'Larkenfell',
		...(n % 6 === 5
			? {}
			: { doubles: { rating: to2(4.6 - n * 0.07), reliability: 12 + n * 3, provisional: false } })
	};
});

/** The place players' settings: shown to signed-in players and in search, but in no ranking. */
export const PLACE_PRIVACY: PrivacyOut = {
	...signedIn,
	ranking_visibility: 'private',
	area_ranking_visibility: 'private'
};

/** A place player's current rating, or none. */
export function placeRatings(player: FixtureRankingPlayer): RatingsByFormat {
	const n = PLACE_PLAYERS.indexOf(player);
	return player.doubles ? { doubles: rankingRating('doubles', n, player.doubles) } : {};
}
