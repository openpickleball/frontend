import { SvelteSet } from 'svelte/reactivity';
import { session } from '#lib/features/auth/index.js';

/**
 * The organizers with a close out (frontend#994), from the press until the membership is dropped, or
 * the close failed or was canceled. It outlives the dialog: the player can go Back while the close is
 * out, and come to the button again. In memory only.
 */
const out = new SvelteSet<string>();
/** By account, so nothing holds another account's button. */
const keyOf = (organizer: string) => `${session.email} ${organizer}`;

/** Is a close of this organizer out, for the account signed in now? */
export const isClosing = (organizer: string): boolean => out.has(keyOf(organizer));

/** Notes a close that begins. Call what it gives on every way out. */
export function closeBegins(organizer: string): () => void {
	const key = keyOf(organizer);
	out.add(key);
	return () => void out.delete(key);
}
