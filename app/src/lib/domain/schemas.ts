/**
 * Zod 4 schemas for the forms: recording a match and the account forms.
 *
 * Field keys in the issues follow the backend's 422 `fields` once `body.` is
 * stripped (`team_a.0`, `games.1`, `played_on`), so a form can show a client-side
 * issue and a server-side one under the same key. Use `zodFieldErrors` to read them.
 *
 * A game's key can be `games.<i>` (a score rule) or `games.<i>.team_a` (the server's
 * schema check on one score), so a form groups game errors by the `games.<i>` prefix.
 */
import { z } from './zod';
import { emailError, lowercase, normalizeEmail } from './email';
import { estimatedRatingSchema } from './estimate';
import {
	EVENT_KINDS,
	type BestOf,
	type GameTarget,
	type MatchFormat,
	type ScoringType,
	type WinBy
} from './models';
import {
	groupIssues,
	validateMatch,
	type FieldErrors,
	type GameScore,
	type ValidatedMatch
} from './scores';

export { emailError, normalizeEmail };

/** The names of the form's fields mapped to the backend's. Keys of any other shape pass through. */
const BACKEND_FIELD: Record<string, string> = {
	teamA: 'team_a',
	teamB: 'team_b',
	playedOn: 'played_on',
	bestOf: 'best_of',
	gameTarget: 'game_target',
	scoringType: 'scoring_type',
	winBy: 'win_by',
	scoreCap: 'score_cap'
};

function backendKey(path: readonly PropertyKey[]): string {
	return path.map((segment) => BACKEND_FIELD[String(segment)] ?? String(segment)).join('.');
}

/** Groups a Zod error's messages by backend-style field key. */
export function zodFieldErrors(error: z.ZodError): FieldErrors {
	return groupIssues(
		error.issues.map((issue) => ({
			field: backendKey(issue.path),
			code: issue.code,
			message: issue.message
		}))
	);
}

/**
 * The form's shape, before the rules run. `bestOf`, `gameTarget` and `scoringType`
 * may be left out: the target defaults to 11, the scoring type to side-out and the
 * best-of is inferred from the games.
 */
export type MatchInput = {
	format: MatchFormat;
	/** `YYYY-MM-DD`. */
	playedOn: string;
	/** Player codes, in any spelling `parsePlayerCode` accepts. */
	teamA: readonly string[];
	teamB: readonly string[];
	games: readonly GameScore[];
	bestOf?: BestOf | null;
	gameTarget?: GameTarget | null;
	scoringType?: ScoringType | null;
	/** The margin a game is won by. 2 when left out. */
	winBy?: WinBy | null;
	/** The score a game ends at. No cap when left out or null. */
	scoreCap?: number | null;
};

/**
 * Parsing gives a `ValidatedMatch`: codes normalized, defaults applied, best-of
 * inferred. It runs the same rules as the backend (`validateMatch`).
 */
export const matchInputSchema = z
	.object({
		// The choices are checked by `validateMatch`, so their messages are the backend's.
		format: z.unknown().optional(),
		playedOn: z.string('Enter the date played as a date.'),
		// Also checked by `validateMatch`, so one bad value never hides the other issues.
		teamA: z.unknown().optional(),
		teamB: z.unknown().optional(),
		games: z.unknown().optional(),
		bestOf: z.unknown().optional(),
		gameTarget: z.unknown().optional(),
		scoringType: z.unknown().optional(),
		winBy: z.unknown().optional(),
		scoreCap: z.unknown().optional()
	})
	.transform((input, ctx): ValidatedMatch => {
		const result = validateMatch(input);
		if (!result.ok) {
			for (const issue of result.error) {
				ctx.addIssue({
					code: 'custom',
					message: issue.message,
					path: issue.field.split('.').map((part) => (/^\d+$/.test(part) ? Number(part) : part)),
					params: { code: issue.code }
				});
			}
			return z.NEVER;
		}
		return result.value;
	});

// Accounts

/**
 * The shortest password the backend takes: Django's `MinimumLengthValidator`,
 * which `AUTH_PASSWORD_VALIDATORS` lists with no options, so 8. The backend also
 * refuses common and entirely numeric passwords and ones like the email address.
 * Only the server can check those, and its message is shown when it does.
 */
export const PASSWORD_MIN_LENGTH = 8;

/** A new address for sign-up: normalized as the backend does (NFKC, strip, lowercase), then checked. */
export const emailSchema = z
	.string('Enter your email address.')
	.transform(normalizeEmail)
	.superRefine((email, ctx) => {
		const message = emailError(email);
		if (message) ctx.addIssue({ code: 'custom', message });
	});

/**
 * An address for logging in or requesting a password reset. The backend only recognizes a canonical address
 * (`is_canonical_email`): ASCII once stripped, so a lookalike that NFKC would fold
 * onto an account's address does not log in. This strips and lowercases but does
 * not apply NFKC.
 */
export const canonicalEmailSchema = z
	.string('Enter your email address.')
	.transform((email) => email.trim())
	.superRefine((email, ctx) => {
		const message = emailError(email);
		if (message) ctx.addIssue({ code: 'custom', message });
	})
	.transform(lowercase);

/** A new password, for sign-up and a reset. Not trimmed. */
export const newPasswordSchema = z
	.string('Enter a password.')
	.min(PASSWORD_MIN_LENGTH, `Use at least ${PASSWORD_MIN_LENGTH} characters.`);

/** The earliest birth year the backend takes. `apps/players/age.py`. */
export const BIRTH_YEAR_MIN = 1900;

/** The form's text, stripped, or `''` when the field was left out. */
const fieldText = z
	.string()
	.optional()
	.transform((text) => (text ?? '').trim());

/**
 * A birth month from the form's select: `'1'` to `'12'`, given as a number. The messages
 * match the backend's. Only the month and year are asked for (ADR 0017).
 */
export const birthMonthSchema = fieldText.transform((text, ctx) => {
	if (!text) {
		ctx.addIssue({ code: 'custom', message: 'Enter your birth month.' });
		return z.NEVER;
	}
	const month = /^\d+$/.test(text) ? Number(text) : NaN;
	if (!(month >= 1 && month <= 12)) {
		ctx.addIssue({ code: 'custom', message: 'Enter a month from 1 to 12.' });
		return z.NEVER;
	}
	return month;
});

/**
 * A birth year typed as text, given as a number: a whole number from 1900 to this year.
 * There is no minimum age here. The backend decides who can sign up.
 */
export const birthYearSchema = fieldText.transform((text, ctx) => {
	if (!/^\d+$/.test(text)) {
		ctx.addIssue({ code: 'custom', message: 'Enter your birth year.' });
		return z.NEVER;
	}
	const year = Number(text);
	if (year < BIRTH_YEAR_MIN) {
		ctx.addIssue({ code: 'custom', message: `Enter a birth year of ${BIRTH_YEAR_MIN} or later.` });
		return z.NEVER;
	}
	if (year > new Date().getFullYear()) {
		ctx.addIssue({ code: 'custom', message: 'Enter a birth year that has passed.' });
		return z.NEVER;
	}
	return year;
});

/** The division a player signs up for: the backend's `gender_division`. */
export const genderDivisionSchema = z.enum(['mens', 'womens'], 'Choose man or woman.');

/**
 * The longest first name the backend takes, and the longest `${first} ${last}`, counted in
 * code points. Backend `apps/accounts/forms.py`. The pair limit of 64 includes the space, so
 * the message says 63.
 */
export const SIGNUP_FIRST_NAME_MAX_LENGTH = 61;
export const SIGNUP_NAME_MAX_LENGTH = 64;

/** Length in code points, as the backend counts it (not UTF-16 units). */
function codePoints(text: string): number {
	return [...text].length;
}

/** The first name, stripped. Empty or too long is an issue. */
const firstNameSchema = z
	.string('Enter your first name.')
	.transform((text) => text.trim())
	.superRefine((text, ctx) => {
		if (!text) {
			ctx.addIssue({ code: 'custom', message: 'Enter your first name.' });
		} else if (codePoints(text) > SIGNUP_FIRST_NAME_MAX_LENGTH) {
			ctx.addIssue({
				code: 'custom',
				message: `Your first name can be at most ${SIGNUP_FIRST_NAME_MAX_LENGTH} characters.`
			});
		}
	});

/** The last name, stripped. The pair's length is checked on the whole form. */
const lastNameSchema = z
	.string('Enter your last name.')
	.transform((text) => text.trim())
	.refine((text) => text !== '', 'Enter your last name.');

type NameFields = { first_name?: unknown; last_name?: unknown };

/** Do the two names fit together? Only checked when both are strings. */
const namesFit = (value: NameFields): boolean =>
	typeof value.first_name !== 'string' ||
	typeof value.last_name !== 'string' ||
	codePoints(`${value.first_name.trim()} ${value.last_name.trim()}`) <= SIGNUP_NAME_MAX_LENGTH;

/**
 * Check the two names together, as the backend does: only when both are given and the first
 * name alone is fine. Runs even when another field fails, so every message shows at once.
 */
const namesTogether = {
	message: `Your first and last name together can be at most ${SIGNUP_NAME_MAX_LENGTH - 1} characters.`,
	path: ['last_name'],
	when: ({ value }: { value: unknown }) => {
		const { first_name, last_name } = (value ?? {}) as NameFields;
		if (typeof first_name !== 'string' || typeof last_name !== 'string') return false;
		const first = first_name.trim();
		return (
			first !== '' && last_name.trim() !== '' && codePoints(first) <= SIGNUP_FIRST_NAME_MAX_LENGTH
		);
	}
};

/**
 * A first and last name with signup's checks and messages. The create's body takes them when
 * the backend holds no sign-up details (backend `PlayerNamesForm`), so the rules are the same.
 */
export const playerNamesSchema = z
	.object({ first_name: firstNameSchema, last_name: lastNameSchema })
	.refine(namesFit, namesTogether);

/** What the form holds for the optional city: the typed text and the suggestion picked, if any. */
export type CityInput = { text: string; chosen: { city: string; region: string } | null };

/**
 * The optional city. A picked suggestion gives `city` and `region`. Empty text gives neither.
 * Text without a picked suggestion is an issue: only a place from the list is sent. Sign-up and
 * Profile details use it.
 */
export const citySchema = z
	.object({
		text: z.string().optional(),
		chosen: z.object({ city: z.string(), region: z.string() }).nullable().optional()
	})
	.optional()
	.transform((input, ctx): { city?: string; region?: string } => {
		if (input?.chosen) {
			const { city, region } = input.chosen;
			return region === '' ? { city } : { city, region };
		}
		if (!(input?.text ?? '').trim()) return {};
		ctx.addIssue({
			code: 'custom',
			message: 'Choose your city from the list, or clear the field.'
		});
		return z.NEVER;
	});

/** An agreement: only `true` accepts. */
const agreement = (message: string) =>
	z
		.boolean(message)
		.refine((value) => value === true, message)
		.transform((): true => true);

const accountShape = {
	email: emailSchema,
	password: newPasswordSchema,
	password_confirm: z.string("The passwords don't match.")
};

const detailsShape = {
	birth_month: birthMonthSchema,
	birth_year: birthYearSchema,
	gender_division: genderDivisionSchema,
	first_name: firstNameSchema,
	last_name: lastNameSchema,
	city: citySchema,
	estimated_rating: estimatedRatingSchema,
	accepted_terms: agreement('Accept the Terms of Service.'),
	accepted_privacy: agreement('Accept the Privacy Policy.')
};

const passwordsMatch = {
	message: "The passwords don't match.",
	path: ['password_confirm'],
	// Also check it when another field is wrong, so every message shows at once.
	when: ({ value }: { value: unknown }) => {
		const { password, password_confirm } = (value ?? {}) as Record<string, unknown>;
		return typeof password === 'string' && typeof password_confirm === 'string';
	}
};

/** Step 1 of sign-up: the account. `password_confirm` is a typo guard and is not in the output. */
export const signupAccountSchema = z
	.object(accountShape)
	.refine((input) => input.password_confirm === input.password, passwordsMatch)
	.transform(({ email, password }) => ({ email, password }));

/** The age screen: birth month and year as numbers. The backend decides who can sign up. */
export const signupAgeSchema = z.object({
	birth_month: birthMonthSchema,
	birth_year: birthYearSchema
});

type DetailsParsed = {
	birth_month: number;
	birth_year: number;
	gender_division: 'mens' | 'womens';
	first_name: string;
	last_name: string;
	city: { city?: string; region?: string };
	estimated_rating?: string;
	accepted_terms: true;
	accepted_privacy: true;
};

/**
 * The details as the request body has them: `city` and `region` at the top level, and no key for a
 * city or an estimate that wasn't given.
 */
function detailsBody(input: DetailsParsed) {
	// Named keys only, so anything else on the input (such as a password confirmation) is left out.
	return {
		birth_year: input.birth_year,
		birth_month: input.birth_month,
		gender_division: input.gender_division,
		first_name: input.first_name,
		last_name: input.last_name,
		...input.city,
		...(input.estimated_rating === undefined ? {} : { estimated_rating: input.estimated_rating }),
		accepted_terms: input.accepted_terms,
		accepted_privacy: input.accepted_privacy
	};
}

/** The details screen: age, gender, names, optional city and estimated rating, and the two agreements. */
export const signupDetailsSchema = z
	.object(detailsShape)
	.refine(namesFit, namesTogether)
	.transform(detailsBody);

/** The whole sign-up, for the final send. The output is exactly the request body. */
export const signupSchema = z
	.object({ ...accountShape, ...detailsShape })
	.refine((input) => input.password_confirm === input.password, passwordsMatch)
	.refine(namesFit, namesTogether)
	.transform((input) => ({ email: input.email, password: input.password, ...detailsBody(input) }));

/** Finishing a sign-up that started with a provider: the same details, and no password. */
export const providerSignupSchema = z
	.object({ email: emailSchema, ...detailsShape })
	.refine(namesFit, namesTogether)
	.transform((input) => ({ email: input.email, ...detailsBody(input) }));

export const passwordResetRequestSchema = z.object({ email: canonicalEmailSchema });
export const passwordResetSchema = z.object({
	key: z.string('The reset link is not valid.').min(1, 'The reset link is not valid.'),
	password: newPasswordSchema
});

const newPasswordShape = {
	new_password: newPasswordSchema,
	new_password_confirm: z.string("The new passwords don't match.")
};

const newPasswordsMatch = {
	message: "The new passwords don't match.",
	path: ['new_password_confirm'],
	// Also check it when another field is wrong, so every message shows at once.
	when: ({ value }: { value: unknown }) => {
		const { new_password, new_password_confirm } = (value ?? {}) as Record<string, unknown>;
		return typeof new_password === 'string' && typeof new_password_confirm === 'string';
	}
};

/**
 * Changing the password while signed in. The new password follows the same rule as sign-up, and
 * `new_password_confirm` is a typo guard that is not in the output. The keys are the backend's,
 * so its field errors land on the same fields. Neither password is trimmed.
 */
export const passwordChangeSchema = z
	.object({
		current_password: z
			.string('Enter your current password.')
			.min(1, 'Enter your current password.'),
		...newPasswordShape
	})
	.refine((input) => input.new_password_confirm === input.new_password, newPasswordsMatch)
	.transform(({ current_password, new_password }) => ({ current_password, new_password }));

/** The same for an account that has no password yet: there is no current one to send. */
export const passwordSetSchema = z
	.object(newPasswordShape)
	.refine((input) => input.new_password_confirm === input.new_password, newPasswordsMatch)
	.transform(({ new_password }) => ({ current_password: null, new_password }));

export type SignupInput = z.input<typeof signupSchema>;
export type SignupAccountInput = z.input<typeof signupAccountSchema>;
export type SignupDetailsInput = z.input<typeof signupDetailsSchema>;
export type SignupAgeInput = z.input<typeof signupAgeSchema>;
export type PasswordResetRequestInput = z.input<typeof passwordResetRequestSchema>;
export type PasswordResetInput = z.input<typeof passwordResetSchema>;
export type PasswordChangeInput = z.input<typeof passwordChangeSchema>;

/** The longest Event name the backend stores. */
export const EVENT_NAME_MAX = 200;

const eventDate = (message: string) => z.string(message).min(1, message);

/**
 * The Event form. Keys and output are the create request body (`EventCreateIn`), so a client
 * issue and a 422 field land under the same key. The checks are a convenience: the backend
 * checks again. A blank club is sent as no club.
 */
export const eventInputSchema = z
	.object({
		name: z
			.string("Enter the Event's name.")
			.trim()
			.min(1, "Enter the Event's name.")
			.max(EVENT_NAME_MAX, `Keep the name to ${EVENT_NAME_MAX} characters or fewer.`),
		kind: z.enum(EVENT_KINDS, 'Choose the kind of Event.'),
		organizer: z.string('Choose an organizer.').min(1, 'Choose an organizer.'),
		club: z
			.string()
			.nullish()
			.transform((club) => club?.trim() || null),
		start_date: eventDate('Enter the start date.'),
		end_date: eventDate('Enter the end date.')
	})
	.refine((input) => !input.start_date || !input.end_date || input.end_date >= input.start_date, {
		path: ['end_date'],
		message: 'The end date cannot be before the start date.',
		// Check the order even when another field failed, so every problem shows at once.
		when: ({ value }) => {
			const dates = (value ?? {}) as Record<string, unknown>;
			return typeof dates.start_date === 'string' && typeof dates.end_date === 'string';
		}
	});

export type EventInput = z.input<typeof eventInputSchema>;
export type EventCreateBody = z.output<typeof eventInputSchema>;
