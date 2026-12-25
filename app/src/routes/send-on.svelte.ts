import { untrack } from 'svelte';
import { goto } from '$app/navigation';
import { navigating } from '$app/state';

/**
 * Sends the player on to `target` once it gives an address, replacing the page's own history entry.
 * Call it while the page initializes.
 *
 * It waits while any navigation is under way (frontend#965). On a Back or Forward the browser is on
 * the other entry at once, so a replace then would write over the entry the player went to. When
 * that navigation ends and the page is still there, it goes then.
 */
export function sendOn(target: () => string | null): void {
	$effect(() => {
		const address = target();
		if (navigating.to || address === null) return;
		// eslint-disable-next-line svelte/no-navigation-without-resolve -- the page resolves it
		untrack(() => void goto(address, { replaceState: true }));
	});
}
