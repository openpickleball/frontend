/**
 * The email address rules, and the check of the sign-in form. No Zod here, on purpose: Sign in is
 * the first page a signed-out player downloads, and Zod is about 26 KB gzipped (frontend#863).
 * The Zod schemas in `schemas.ts` use the same rules.
 */

/** The longest email address the backend stores. `apps/accounts/validators.py`: `EMAIL_MAX_LENGTH`. */
export const EMAIL_MAX_LENGTH = 254;

/** Lowercase per character, as the backend does. */
export function lowercase(text: string): string {
	return [...text].map((c) => c.toLowerCase()).join('');
}

/** NFKC, strip, lowercase per character: `normalize_email_address` in the backend. */
export function normalizeEmail(email: string): string {
	return lowercase(email.normalize('NFKC').trim());
}

// Django's EmailValidator, reduced to what a browser can check.
const LOCAL_PART = String.raw`[-!#$%&'*+/=?^_\`{}|~0-9a-z]+(?:\.[-!#$%&'*+/=?^_\`{}|~0-9a-z]+)*`;
const LABEL = String.raw`[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?`;
// The last label: letters or hyphens, 2 to 63, no leading or trailing hyphen, or `xn--`.
const TLD = String.raw`(?:[a-z](?:[a-z-]{0,61}[a-z])|xn--[a-z0-9-]{1,57}[a-z0-9])`;
const EMAIL_FORMAT = new RegExp(`^${LOCAL_PART}@(?:(?:${LABEL}\\.)+${TLD}|localhost)$`, 'i');

/** The first rule an already-normalized address breaks, in the backend's order: ASCII, length, format. */
export function emailError(normalized: string): string | null {
	// eslint-disable-next-line no-control-regex
	if (!/^[\u0000-\u007f]*$/.test(normalized)) {
		return 'Email addresses may contain only ASCII characters.';
	}
	if (normalized.length > EMAIL_MAX_LENGTH) {
		return `Email addresses may be at most ${EMAIL_MAX_LENGTH} characters.`;
	}
	if (!EMAIL_FORMAT.test(normalized)) return 'Enter a valid email address.';
	return null;
}

export type LoginInput = { email: string; password: string };

type LoginResult =
	| { success: true; data: LoginInput }
	| { success: false; error: { issues: { path: ['email' | 'password']; message: string }[] } };

/**
 * The sign-in form's check, with the answer a Zod schema's `safeParse` gives. The address follows
 * `canonicalEmailSchema`: stripped and lowercased, never NFKC. The password only has to be there.
 */
export const loginSchema = {
	safeParse({ email, password }: LoginInput): LoginResult {
		const address = email.trim();
		const issues: { path: ['email' | 'password']; message: string }[] = [];
		const problem = emailError(address);
		if (problem) issues.push({ path: ['email'], message: problem });
		if (password === '') issues.push({ path: ['password'], message: 'Enter your password.' });
		if (issues.length > 0) return { success: false, error: { issues } };
		return { success: true, data: { email: lowercase(address), password } };
	}
};
