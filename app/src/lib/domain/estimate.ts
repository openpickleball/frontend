import { z } from './zod';

/** The question and the line under its box, for sign-up and Finish your player profile. */
export const ESTIMATE_LABEL = 'What is your estimated rating? (optional)';
export const ESTIMATE_HINT =
	"A number from 2.00 to 8.00. It doesn't change your rating, and only you can see it. You can remove it later, but not change it.";

const NOT_IN_RANGE = 'Enter a number from 2.00 to 8.00.';
const MAX_LENGTH = 32;

/**
 * Why the backend would refuse the text, or null. Its rules in its order
 * (`parse_estimated_rating`): a plain number, the range, then the decimals. The range is read from
 * the digits, because a float would round 8.00000000000000000001 to 8. Only the message for a
 * decimal comma is the app's own.
 */
function estimateProblem(text: string): string | null {
	if (/^-?[0-9]+,[0-9]+$/.test(text)) return 'Use a point for decimals, not a comma.';
	const parts = /^(-?)([0-9]+)(?:\.([0-9]+))?$/.exec(text);
	if (text.length > MAX_LENGTH || !parts) return NOT_IN_RANGE;
	const [, minus, whole, decimals = ''] = parts;
	const units = Number(whole);
	const over = units > 8 || (units === 8 && /[1-9]/.test(decimals));
	if (minus || units < 2 || over) return NOT_IN_RANGE;
	return decimals.length > 2 ? 'Enter at most two decimal places.' : null;
}

/**
 * The player's own optional estimate of their rating: the text as typed, without the spaces around
 * it, or undefined for an empty box. It stays text, because the backend reads a JSON number as the
 * nearest float.
 */
export const estimatedRatingSchema = z
	.string()
	.optional()
	.transform((input, ctx): string | undefined => {
		const text = (input ?? '').trim();
		if (text === '') return undefined;
		const message = estimateProblem(text);
		if (message === null) return text;
		ctx.addIssue({ code: 'custom', message });
		return z.NEVER;
	});
