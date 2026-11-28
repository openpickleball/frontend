import type { AppError } from '#lib/api/index.js';

/** The backend's code for a password found in a data breach (backend `apps/accounts/breached.py`). */
export const PASSWORD_BREACHED = 'password_breached';

/**
 * Our own text for a breached password, the same on every form. It names no service and makes
 * no claim about the player's own account.
 */
export const BREACHED_PASSWORD_MESSAGE =
	'This password has shown up in a data breach, so others may know it. Choose a different one.';

/**
 * The message to show on a password field for a failed call. A breached password wins over the
 * other rules, because tweaking the password will not fix it. Otherwise the backend's first
 * message for the field. Undefined when the field has no error. `field` is `new_password` on the
 * password change form.
 */
export function passwordRuleMessage(error: AppError, field = 'password'): string | undefined {
	if (error.fieldCodes?.[field]?.includes(PASSWORD_BREACHED)) return BREACHED_PASSWORD_MESSAGE;
	return error.fields[field]?.[0];
}
