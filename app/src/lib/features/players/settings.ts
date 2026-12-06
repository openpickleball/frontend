import { birthYearSchema, playerNamesSchema } from '#lib/domain/index.js';
import type { SwitchKey } from './types.js';

/**
 * The privacy settings a player can switch either way, in the order the profile lists them,
 * with their labels. Current ratings (`rating`) have their own row, because of their rules.
 */
export const PRIVACY_ROWS: readonly { key: SwitchKey; label: string }[] = [
	{ key: 'match_history', label: 'Match history' },
	{ key: 'stats', label: 'Stats' },
	{ key: 'rating_history', label: 'Rating history' },
	{ key: 'home_club', label: 'Home club' },
	{ key: 'city_region', label: 'City and region' },
	{ key: 'gender_division', label: 'Gender division' },
	{ key: 'age_group', label: 'Age group' },
	{ key: 'search', label: 'Player search' }
];

/**
 * The ranking switches, in order. The first is the main one: while it is off, the backend lists
 * the player in no ranking, whatever the other two say (backend ADR 0077).
 */
export const RANKING_ROWS: readonly { key: SwitchKey; label: string; note: string }[] = [
	{
		key: 'ranking',
		label: 'Appear in rankings',
		note: 'Rankings list players by rating, with their name and OPEN Code.'
	},
	{
		key: 'area_ranking',
		label: 'Appear in rankings for my area',
		note: 'Rankings for a region or city. They also need City and region shown.'
	},
	{
		key: 'division_ranking',
		label: "Appear in men's and women's doubles rankings",
		note: 'These rankings show your gender division.'
	}
];

/**
 * The line under a privacy switch's state, or `null` for none. Match history says which matches
 * others see. The gender division says what it doesn't hide, since a men's or women's doubles
 * rating shows the division (backend ADR 0080). The age group says it is a band, never the age.
 * `nameLocked` is the backend's `name_format_locked`, true while the player is 13 to 17: such a
 * player has no age group yet, but may still choose. The app never works out an age.
 */
export function privacyNote(key: SwitchKey, shown: boolean, nameLocked: boolean): string | null {
	switch (key) {
		case 'match_history':
			return shown ? 'Other signed-in players see your confirmed matches.' : null;
		case 'gender_division':
			return "Men's or women's. Hiding it doesn't hide a rating in men's or women's doubles.";
		case 'age_group':
			return nameLocked
				? 'You have no age group until you turn 18. This choice applies from then.'
				: '18+, 35+, 50+ or 65+, never your exact age.';
		case 'search':
			if (!shown) {
				return nameLocked
					? 'You stay out of search until you turn 18. Other players can still add you to a match by your OPEN Code.'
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
