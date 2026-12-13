import type { AppError } from '#lib/api/index.js';
import { waitText } from '#lib/features/find-players/index.js';

/** What to tell the player about a call that failed and can be tried again. A 429 says when. */
export function problemText(error: AppError): string {
	return error.kind === 'throttled'
		? `Too many tries. Try again ${waitText(error.retryAfter ?? null)}.`
		: error.message;
}
