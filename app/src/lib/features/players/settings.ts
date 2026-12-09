import { birthYearSchema, playerNamesSchema } from '#lib/domain/index.js';
import type { VisibilityKey } from './types.js';

/**
 * The privacy switches, in the order the profile lists them, with their labels. Matches, rating
 * history and current ratings have none: every signed-in player sees them (backend ADR 0097).
 * Profile picture shows only when it is relevant: see `privacyRows`.
 */
export const PRIVACY_ROWS: readonly { key: VisibilityKey; label: string }[] = [
	{ key: 'picture', label: 'Profile picture' },
	{ key: 'stats', label: 'Stats' },
	{ key: 'home_club', label: 'Home club' },
	{ key: 'city_region', label: 'City and region' },
	{ key: 'gender_division', label: 'Gender division' },
	{ key: 'age_group', label: 'Age group' },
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
 * The ranking switches, in order. The first is the main one: while it is off, the backend lists
 * the player in no ranking, whatever the area one says (backend ADR 0077).
 */
export const RANKING_ROWS: readonly { key: VisibilityKey; label: string; note: string }[] = [
	{
		key: 'ranking',
		label: 'Appear in rankings',
		note: 'Rankings list players by rating, with their name and OPEN Code.'
	},
	{
		key: 'area_ranking',
		label: 'Appear in rankings for my area',
		note: 'Rankings for a region or city. They also need City and region shown.'
	}
];

/**
 * The line for City and region while it is locked off. Nothing turns on by itself at 18 (backend
 * ADR 0097): from then, the player may turn it on.
 */
export const CITY_REGION_FROM_18 = 'You can show your city and region from age 18.';

/** The line for Profile picture while it is locked off, as for City and region. */
export const PICTURE_FROM_18 = 'You can show your profile picture from age 18.';

/**
 * The settings the backend won't let a player aged 13 to 17 widen to signed-in players
 * (`_WIDEN_FROM_18_MESSAGES`, backend ADR 0097). Narrowing them always works.
 */
export const LOCKED_BEFORE_18: ReadonlySet<VisibilityKey> = new Set([
	'search',
	'city_region',
	'gender_division',
	'ranking',
	'picture'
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
 * The line under a privacy switch's state, or `null` for none. The gender division says what
 * else it hides, since a mixed, men's or women's doubles rating names it (backend ADR 0097). The
 * age group says it is a band, never the age. A setting locked before 18 says from when it can be
 * turned on while it is off. Rankings don't read the gender division: they have their own settings.
 * `nameLocked` is the backend's `name_format_locked`, true while the player is 13 to 17: such a
 * player has no age group yet, but may still choose.
 */
export function privacyNote(
	key: VisibilityKey,
	shown: boolean,
	nameLocked: boolean
): string | null {
	const locked = lockedOff(key, shown, nameLocked);
	switch (key) {
		case 'city_region':
			return locked ? CITY_REGION_FROM_18 : null;
		case 'picture':
			return locked ? PICTURE_FROM_18 : null;
		case 'gender_division':
			return locked
				? "Men's or women's. You can show it from age 18. While it is hidden, so are your mixed, men's and women's doubles ratings."
				: "Men's or women's. Hiding it also hides your mixed, men's and women's doubles ratings on your profile. Rankings follow your ranking settings.";
		case 'age_group':
			return nameLocked
				? 'You have no age group until you turn 18. This choice applies from then.'
				: '18+, 35+, 50+ or 65+, never your exact age.';
		case 'search':
			if (!shown) {
				return locked
					? 'You can be in player search from age 18. Other players can still add you to a match by your OPEN Code.'
					: 'Other players can still add you to a match by your OPEN Code.';
			}
			return 'Other players can still add you to a match by your OPEN Code, and your profile still opens by code.';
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
	if (values.gender_division === '') errors.gender_division = 'Choose a gender division.';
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
	if (Object.keys(errors).length > 0 || !names.success || !year.success) {
		return { ok: false, errors };
	}
	return {
		ok: true,
		value: {
			birth_month: Number(values.birth_month),
			birth_year: year.data,
			gender_division: values.gender_division,
			first_name: names.data.first_name,
			last_name: names.data.last_name
		}
	};
}
