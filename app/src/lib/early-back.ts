/**
 * Back or Forward pressed while a reloaded page still starts (frontend#960).
 *
 * After a reload, Back to a page of the app is a `popstate` event in the same document. SvelteKit
 * listens for it only once its first navigation is done. That navigation then writes the page it
 * started on over the entry the player went to, so waiting does not help. So the app keeps the last
 * early press, puts its entry back once the router listens, and tells the router about it.
 *
 * Known limit: only the last press is kept. If the player presses again after that first navigation
 * wrote its page and before the timer below runs, they still get the page they asked for, but the
 * entry of the first press stays overwritten and shows the page they reloaded.
 *
 * Import nothing here. The file is in no layer, like `pilot.ts`.
 */
type Entry = { state: unknown; address: string };

let pressed: Entry | null = null;
let stop = () => {};

/**
 * Call as the last step of the client's `init`. SvelteKit reads which entry it is on right after
 * that, so a press before it already works.
 */
export function watchEarlyBack(): void {
	const start = JSON.stringify(history.state);
	const keep = ({ state }: PopStateEvent) => {
		// On the entry the page started on, the page that shows is already the right one. A replay after
		// a guard redirect would put the guarded address over it. No state: not an entry of the router.
		const same = JSON.stringify(state) === start;
		pressed = state && !same ? { state, address: location.href } : null;
	};
	window.addEventListener('popstate', keep);
	stop = () => window.removeEventListener('popstate', keep);
}

/** Call after every navigation, with its type. Only the first one after `watchEarlyBack` counts. */
export function replayEarlyBack(type: string): void {
	const stopWatching = stop;
	stop = () => {};
	// The router adds its listener in the microtasks after this, so a timer lands after it. Until
	// then this one still listens, so no press falls between the two.
	setTimeout(() => {
		stopWatching();
		const entry = pressed;
		pressed = null;
		// Any other type: the app opened another page meanwhile, and that one stays.
		if (!entry || type !== 'enter') return;
		history.replaceState(entry.state, '', entry.address);
		window.dispatchEvent(new PopStateEvent('popstate', { state: entry.state }));
	});
}
