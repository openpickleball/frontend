/**
 * For tests only. What the agreements tests share: the address of the mocked API, the 403 body the
 * hold answers with, and the agreements list the backend sends.
 */
export const BASE = 'http://localhost';

/** The agreements address, for handlers that match any origin. */
export const AGREEMENTS_PATH = '*/api/v1/accounts/me/agreements';

/** The body of a 403 `agreements_required`. */
export const HELD = { code: 'agreements_required', message: 'x', errors: [] };

/** The list with the Terms accepted and the Privacy Policy pending, or not. */
export function list(pending: boolean) {
	return {
		agreements: [
			{ agreement: 'terms_of_service', current_version: 3, accepted_version: 3, pending: false },
			{ agreement: 'privacy_policy', current_version: 8, accepted_version: 7, pending }
		]
	};
}
