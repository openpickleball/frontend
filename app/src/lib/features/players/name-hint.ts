/**
 * The name of the player whose page is opening (frontend#869), so its title can say it while the
 * page loads: that title is what SvelteKit announces. A list or link that shows the name gives it
 * on a press, and a loaded profile keeps it for its own pages. Only a hint: the backend's name
 * always wins. One player, in memory only, for the account that was here then.
 */
import { session, type AccountMark } from '#lib/features/auth/index.js';

let hint: { code: string; name: string; account: AccountMark; signOuts: number } | null = null;

export function hintPlayerName(code: string, name: string): void {
	hint = { code, name, account: session.mark(), signOuts: session.signOutRevision };
}

/** The name for `code`, or null. Never after a sign out or for another account. */
export function playerNameHint(code: string): string | null {
	if (hint?.code !== code) return null;
	if (!session.isCurrent(hint.account) || hint.signOuts !== session.signOutRevision) return null;
	return hint.name;
}

/** The backend says there is no such player here, so the name is never used again. */
export function forgetPlayerName(code: string): void {
	if (hint?.code === code) hint = null;
}
