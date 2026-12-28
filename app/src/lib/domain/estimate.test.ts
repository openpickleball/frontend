/**
 * The player's own estimate of their rating, as the forms check it before they send it. The rules
 * and their order are the backend's `parse_estimated_rating` (`apps/players/estimate.py`, v0.3.0).
 */
import { describe, expect, it } from 'vitest';
import { ESTIMATE_HINT, ESTIMATE_LABEL, estimatedRatingSchema } from './estimate';
import { providerSignupSchema, signupDetailsSchema, signupSchema, zodFieldErrors } from './schemas';

const RANGE = 'Enter a number from 2.00 to 8.00.';
const DECIMALS = 'Enter at most two decimal places.';
const COMMA = 'Use a point for decimals, not a comma.';

describe('estimatedRatingSchema', () => {
	it.each(['3', '3.5', '3.50', '2', '2.00', '8', '8.00', '03.5'])(
		'gives %j as the text typed',
		(text) => {
			expect(estimatedRatingSchema.parse(text)).toBe(text);
		}
	);

	it('drops only the spaces around it', () => {
		expect(estimatedRatingSchema.parse('  3.50 ')).toBe('3.50');
		expect(estimatedRatingSchema.parse(`3${' '.repeat(40)}`)).toBe('3');
	});

	it.each(['', '   ', undefined])('gives nothing for %j', (text) => {
		expect(estimatedRatingSchema.parse(text)).toBeUndefined();
	});

	it.each([
		['abc', RANGE],
		['3.', RANGE],
		['.5', RANGE],
		['+3', RANGE],
		['3e0', RANGE],
		['3 5', RANGE],
		['٣', RANGE],
		['3'.padStart(33, '0'), RANGE],
		['1.99', RANGE],
		['-3', RANGE],
		['0', RANGE],
		['8.01', RANGE],
		['80', RANGE],
		// Out of range before too many decimals, and not rounded into range.
		['8.001', RANGE],
		['8.00000000000000000001', RANGE],
		['1.99999999999999999999', RANGE],
		['3.255', DECIMALS],
		['3.500', DECIMALS],
		['3,5', COMMA],
		['3,', RANGE],
		['3,5,1', RANGE]
	])('refuses %j', (text, message) => {
		const result = estimatedRatingSchema.safeParse(text);
		expect(result.error?.issues.map((issue) => issue.message)).toEqual([message]);
	});
});

describe('the sign-up bodies', () => {
	const details = {
		birth_month: '6',
		birth_year: '1990',
		gender_division: 'mens',
		first_name: 'Sam',
		last_name: 'Rivera',
		city: { text: '', chosen: null },
		accepted_terms: true,
		accepted_privacy: true
	};
	const account = { email: 'sam@example.org', password: 'longenough' };
	const forms = [
		['details', signupDetailsSchema, details],
		['email', signupSchema, { ...account, password_confirm: 'longenough', ...details }],
		['provider', providerSignupSchema, { email: account.email, ...details }]
	] as const;

	it.each(forms)('of %s hold the estimate as text', (_name, schema, input) => {
		expect(schema.parse({ ...input, estimated_rating: ' 3.50 ' }).estimated_rating).toBe('3.50');
	});

	it.each(forms)('of %s have no key for an empty box', (_name, schema, input) => {
		expect(schema.parse({ ...input, estimated_rating: ' ' })).not.toHaveProperty(
			'estimated_rating'
		);
	});

	it.each(forms)('of %s name the field in its error', (_name, schema, input) => {
		const result = schema.safeParse({ ...input, estimated_rating: '9' });
		expect(result.error && zodFieldErrors(result.error)).toEqual({ estimated_rating: [RANGE] });
	});
});

describe('the words', () => {
	it("ask for the player's own estimate, and say it changes no rating", () => {
		expect(ESTIMATE_LABEL).toBe('What is your estimated rating? (optional)');
		expect(ESTIMATE_HINT).toBe(
			"A number from 2.00 to 8.00. It doesn't change your rating, and only you can see it. You can remove it later, but not change it."
		);
	});
});
