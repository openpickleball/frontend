import { birthYearSchema, estimatedRatingSchema, playerNamesSchema } from '#lib/domain/index.js';
import type { VisibilityKey } from './types.js';

/**
 * The privacy switches, in the order the profile lists them, with their labels. Matches, rating
 * history and current ratings have none: every signed-in player sees them (backend ADR 0097).
 * Profile picture shows only when it is relevant: see `privacyRows`.
 */
export const PRIVACY_ROWS: readonly { key: VisibilityKey; label: string }[] = [
	{ key: 'picture', label: 'Profile picture' },
	{ key: 'stats', label: 'Stats' },
	{ key: 'club', label: 'Clubs' },
	{ key: 'city_region', label: 'City and region' },
	{ key: 'gender_division', label: 'Gender' },
	{ key: 'age_group', label: 'Age' },
	{ key: 'search', label: 'Player search' }
];

/**
 * The privacy switches the page shows. Profile picture is left out unless the player has a
 * picture or the backend says they may add one (`MySettings.pictureRelevant`), so nobody sees it
 * while pictures are off.
 */
export function privacyRows(
	pictureRelevant: boolean
): readonly { key: VisibilityKey; label: string }[] {
	return pictureRelevant ? PRIVACY_ROWS : PRIVACY_ROWS.filter((row) => row.key !== 'picture');
}

/**
 * What hiding a detail does to community stats (backend ADR 0153, CS2). The chart by state is not
 * shown yet, so that one says "will". The backend decides who is counted. A player aged 13 to 17
 * doesn't get them: nobody under 18 is ever counted.
 */
export const COMMUNITY_NOTES = {
	city_region: 'While this is hidden, the community chart by state will leave you out.',
	gender_division:
		'While this is hidden, the community chart by gender leaves you out, from its next update.',
	age_group:
		'While this is hidden, the community chart by age leaves you out, from its next update.'
} as const satisfies Partial<Record<VisibilityKey, string>>;

/**
 * The ranking switches, in order. The first is the main one: while it is off, the backend lists
 * the player in no ranking, whatever the area one says (backend ADR 0077).
 */
export const RANKING_ROWS: readonly {
	key: VisibilityKey;
	label: string;
	note: string;
	/**
	 * For adults only, as nobody else is in a ranking or counted: that the main one covers the clubs'
	 * rankings (backend ADR 0175), which have no area, and what turning it off does to community stats
	 * (ADR 0153, CS1 and CS2). The charts of ratings follow the main switch today. The chart by state is
	 * not shown yet.
	 */
	adult: string;
}[] = [
	{
		key: 'ranking',
		label: 'Appear in rankings',
		note: 'Rankings list players by rating, with their name and OPEN Code.',
		adult:
			"This covers your clubs' rankings too. While this is off, every community chart about players leaves you out, from its next update."
	},
	{
		key: 'area_ranking',
		label: 'Appear in rankings for my area',
		note: 'Rankings for a region or city. They also need City and region shown.',
		adult: 'While this is off, the community chart by state will leave you out.'
	}
];

/**
 * The line for City and region while it is locked off. Nothing turns on by itself at 18 (backend
 * ADR 0097): from then, the player may turn it on.
 */
export const CITY_REGION_FROM_18 = 'You can show your city and region from age 18.';

/**
 * What showing the city and region does, for an adult: the search by place on Players finds them
 * (frontend#1000), unless they left player search.
 */
export const CITY_REGION_SEARCH =
	"While you're in player search, other players can also find you by them.";

/** The line for Profile picture while it is locked off, as for City and region. */
export const PICTURE_FROM_18 = 'You can show your profile picture from age 18.';

/** The line for Clubs while it is locked off, as for City and region. */
export const CLUBS_FROM_18 = 'You can show your clubs from age 18.';

/** What Clubs covers: each club the player is in and each club's member list (frontend#993). */
const CLUBS_SHOWN =
	"Your home club and every other club you're in. While you're in player search, you're also in each club's list of members.";
/** The clubs' rankings need Clubs, Player search and Appear in rankings. Adults only, as below. */
const CLUBS_RANKED =
	"If you also appear in rankings, you can be in each club's rankings, with your rating.";
/**
 * A club's matches need only Clubs, of every player in the match, and no membership (backend ADR 0176).
 * Adults only, as below.
 */
const CLUBS_MATCHES =
	"Your confirmed matches can be in clubs' lists of matches, also at clubs you're not in, if every player in them shows their clubs.";

/**
 * Player search is the other half of a member list, and has no part in a club's matches. Adults only,
 * as nobody else is in any of them.
 */
const SEARCH_CLUBS =
	"It also decides whether you can be in your clubs' lists of members and their rankings. It doesn't change clubs' lists of matches.";

/**
 * The settings the backend won't let a player aged 13 to 17 widen to signed-in players
 * (`_WIDEN_FROM_18_MESSAGES`, backend ADR 0097). Narrowing them always works.
 */
export const LOCKED_BEFORE_18: ReadonlySet<VisibilityKey> = new Set([
	'search',
	'city_region',
	'gender_division',
	'ranking',
	'picture',
	'club'
]);

/**
 * Whether a switch can't be turned on: it is off, and the backend would refuse widening it.
 * `nameLocked` is the backend's `name_format_locked`, true while the player is 13 to 17, so the
 * app never works out an age. The backend refuses it anyway: the disabled switch only saves a
 * round trip.
 */
export function lockedOff(key: VisibilityKey, shown: boolean, nameLocked: boolean): boolean {
	return nameLocked && !shown && LOCKED_BEFORE_18.has(key);
}

/**
 * A row's note, then a line for adults only, such as what the switch does to community stats, which
 * is left out before 18.
 */
export function withAdult(note: string, line: string, nameLocked: boolean): string {
	return nameLocked ? note : `${note} ${line}`;
}

/**
 * The line under a privacy switch's state, or `null` for none. The gender says what
 * else it hides, since a mixed, men's or women's doubles rating names it (backend ADR 0097). The
 * age says it is in years, never the birth month or year. A setting locked before 18 says from when it can be
 * turned on while it is off. Rankings don't read the gender: they have their own settings.
 * `nameLocked` is the backend's `name_format_locked`, true while the player is 13 to 17: such a
 * player's age shows to nobody yet, but they may still choose.
 */
export function privacyNote(
	key: VisibilityKey,
	shown: boolean,
	nameLocked: boolean
): string | null {
	const locked = lockedOff(key, shown, nameLocked);
	switch (key) {
		case 'city_region':
			if (locked) return CITY_REGION_FROM_18;
			if (nameLocked) return null;
			return shown
				? `${CITY_REGION_SEARCH} ${COMMUNITY_NOTES.city_region}`
				: COMMUNITY_NOTES.city_region;
		case 'picture':
			return locked ? PICTURE_FROM_18 : null;
		case 'club':
			if (locked) return CLUBS_FROM_18;
			return shown
				? withAdult(CLUBS_SHOWN, `${CLUBS_RANKED} ${CLUBS_MATCHES}`, nameLocked)
				: "You're in no club's list of members, rankings or matches.";
		case 'gender_division':
			if (locked) {
				return "Man or woman. You can show it from age 18. While it is hidden, so are your mixed, men's and women's doubles ratings.";
			}
			return withAdult(
				"Man or woman. Hiding it also hides your mixed, men's and women's doubles ratings on your profile. Rankings follow your ranking settings.",
				COMMUNITY_NOTES.gender_division,
				nameLocked
			);
		case 'age_group':
			return nameLocked
				? "Other players can't see your age until you turn 18. This choice applies from then."
				: `Your age in years, never your birth month or year. ${COMMUNITY_NOTES.age_group}`;
		case 'search':
			if (locked) {
				return 'You can be in player search from age 18. Other players can still add you to a match by your OPEN Code.';
			}
			return withAdult(
				shown
					? 'Other players can still add you to a match by your OPEN Code, and your profile still opens by code.'
					: 'Other players can still add you to a match by your OPEN Code.',
				SEARCH_CLUBS,
				nameLocked
			);
		default:
			return null;
	}
}

/** The details form's values, as typed. Each one is a form field name, as the backend names it. */
export type DetailValues = {
	birth_month: string;
	birth_year: string;
	gender_division: string;
	first_name: string;
	last_name: string;
	estimated_rating: string;
};

/**
 * The body `POST me/player` takes from the details form: with no sign-up details kept, or to
 * replace the kept ones (Change details).
 */
export type DetailBody = {
	birth_month: number;
	birth_year: number;
	gender_division: string;
	first_name: string;
	last_name: string;
	/** The estimate as the text typed. No key when the player gave none. */
	estimated_rating?: string;
};

export type DetailsCheck =
	| { ok: true; value: DetailBody }
	| { ok: false; errors: Partial<Record<keyof DetailValues, string>> };

/**
 * A quick check before the details are sent, with the backend's own messages for a missing
 * value. The backend checks them again, and its messages win.
 */
export function checkDetails(values: DetailValues): DetailsCheck {
	const errors: Partial<Record<keyof DetailValues, string>> = {};
	if (values.birth_month === '') errors.birth_month = 'Enter your birth month.';
	// Signup's rule, 1900 to this year: a future year would get the backend's age refusal,
	// which holds for the rest of the session.
	const year = birthYearSchema.safeParse(values.birth_year);
	if (!year.success) errors.birth_year = year.error.issues[0]?.message ?? 'Enter your birth year.';
	if (values.gender_division === '') errors.gender_division = 'Choose a gender.';
	// Signup's name rules and messages: the backend checks the body's names with the same ones.
	const names = playerNamesSchema.safeParse({
		first_name: values.first_name,
		last_name: values.last_name
	});
	if (!names.success) {
		for (const issue of names.error.issues) {
			const field = issue.path[0] as 'first_name' | 'last_name';
			errors[field] ??= issue.message;
		}
	}
	const estimate = estimatedRatingSchema.safeParse(values.estimated_rating);
	if (!estimate.success) errors.estimated_rating = estimate.error.issues[0]?.message ?? '';
	if (Object.keys(errors).length > 0 || !names.success || !year.success || !estimate.success) {
		return { ok: false, errors };
	}
	return {
		ok: true,
		value: {
			birth_month: Number(values.birth_month),
			birth_year: year.data,
			gender_division: values.gender_division,
			first_name: names.data.first_name,
			last_name: names.data.last_name,
			...(estimate.data === undefined ? {} : { estimated_rating: estimate.data })
		}
	};
}
