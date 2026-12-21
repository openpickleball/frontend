/**
 * Setup for the Simple score check's component tests (frontend#760). The made-up history is in
 * `simple-check-history.svelte.ts`.
 */
import { AppError } from '#lib/api/index.js';
import type { Match } from '#lib/domain/index.js';
import { session } from '#lib/features/auth/index.js';
import { myCode } from '#lib/features/players/index.js';
import { matchCache } from './cache.svelte.js';
import { needsYou } from './needs-you.svelte.js';
import { gotos } from './simple-check-history.svelte.js';
import { TAMSIN, viewerMatch } from './testing.js';

/** A signed-in Tamsin with her code read, and nothing cached. */
export function signInTamsin(): void {
	matchCache.reset();
	myCode.reset();
	needsYou.reset();
	matchCache.setOwnerSource(() => myCode.code);
	session.apply({ status: 'signed_in', email: 'player@example.com' });
	session.organizers = [];
	myCode.code = TAMSIN;
	myCode.status = 'ready';
	gotos.length = 0;
}

/** A match that needs Tamsin to check its score: the other team confirmed it. */
export const toCheck = (overrides: Partial<Match> = {}): Match =>
	viewerMatch({ b: true }, overrides);

/** The 409 the backend answers when a match can't take the action any more. */
export const conflict = (): AppError =>
	new AppError({
		kind: 'conflict',
		status: 409,
		code: 'conflict',
		message: 'Conflict.',
		fields: {}
	});
