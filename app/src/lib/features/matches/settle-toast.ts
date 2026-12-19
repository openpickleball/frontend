import { toast } from 'svelte-sonner';
import type { MatchCode } from '#lib/domain/index.js';
import { session } from '#lib/features/auth/index.js';
import { standingAfterSettle, type SettledStanding } from './services.js';

/**
 * Say that a dispute was settled, in the words for where the match stands now: only the holds list
 * knows whether it counts, so this reads it first. Call it right after the answer to the settle,
 * and don't wait for it before leaving the page. Says nothing when another account is signed in
 * once the list has answered. Never throws.
 */
export async function toastStanding(
	code: MatchCode,
	words: Record<SettledStanding, string>
): Promise<void> {
	const sentBy = session.email;
	const standing = await standingAfterSettle(code);
	if (session.email === sentBy) toast(words[standing]);
}
