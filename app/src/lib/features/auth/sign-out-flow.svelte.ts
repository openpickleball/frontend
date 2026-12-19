/**
 * The one sign out under way on this device, from the press to the page it ends on (frontend#652).
 * The player can be on any page by the time it ends, so the press decides where it goes, and no page
 * waits for it. `logout` makes the call and sets the session.
 */
import { untrack } from 'svelte';
import { goto } from '$app/navigation';
import { page } from '$app/state';
import { afterSignOut, holdsLinkAddress, saysUnconfirmed } from './guard.js';
import { logout } from './services.js';
import { session } from './session.svelte.js';

type Address = Pick<URL, 'pathname' | 'search'>;

let underWay = false;
/** The page whose own sign out is out, when a page pressed it. */
let pressedFor = $state<string | null>(null);

/** Is this page's own sign out out? Not one that is pressed elsewhere, such as the terms notice's. */
export function signingOutFrom(pathname: string): boolean {
	return session.signingOut && pressedFor === pathname;
}

let pushIsOn: () => boolean = () => false;

/** Say how to tell whether push is on here. The sign out turns it off. Returns the undo. */
export function setPushSource(source: () => boolean): () => void {
	pushIsOn = source;
	return () => (pushIsOn = () => false);
}

/** In the address after a lost try that turned push off here, for the notice. */
const PUSH_OFF = 'push=off';
const saysPushOff = (url: Address) => url.search.slice(1).split('&').includes(PUSH_OFF);

/** Did a lost try turn push off here, and is it still off? Stays reactive if the source is. */
export function pushLeftOff(url: Address): boolean {
	return saysPushOff(url) && !pushIsOn();
}

/** Must the next page take the place of this one in the history? */
const inPlace = (url: Address) => holdsLinkAddress(url) || saysUnconfirmed(url);

/**
 * Sign out, and then go on from wherever the player is. `from` is the page whose own sign out this
 * is, if any, and `afterSignOut` says where that leads. A press while another sign out is out joins
 * that one, which goes where its own press said. While the account is being deleted it does nothing:
 * every button is held then.
 */
export async function signOut(from?: Address): Promise<void> {
	if (underWay || session.deleting) return;
	underWay = true;
	pressedFor = from?.pathname ?? null;
	const pressedOn = from ?? window.location;
	const to = afterSignOut(pressedOn, from !== undefined);
	const replace = inPlace(pressedOn);
	const pushOff = pushIsOn() || saysPushOff(pressedOn);
	const pressedAt = window.location.href;
	let worked = true;
	try {
		await logout();
	} catch {
		worked = false;
	} finally {
		underWay = false;
	}
	let path = worked ? to.confirmed : to.unconfirmed;
	if (!worked && pushOff) path += `${path.includes('?') ? '&' : '?'}${PUSH_OFF}`;
	// The guard let pages through while the player was signed in. `invalidateAll` drops one that a
	// hover loaded, and going somewhere stops one that is still opening.
	// eslint-disable-next-line svelte/no-navigation-without-resolve -- afterSignOut() gives a path of the app
	await goto(path, {
		replaceState: inPlace(window.location) || (replace && window.location.href === pressedAt),
		invalidateAll: true,
		// On the page that is already showing, its notice has the focus.
		reset: page.url.pathname !== path.split('?', 1)[0]
	});
}

/**
 * For a page that has nothing to show with nobody signed in, called while it initializes. The guard
 * keeps such a visit away, but a session can also end by itself, while the page opens or after. Then
 * this goes where a sign out on `from` goes. A sign out under way goes on by itself.
 */
export function leaveWhenSignedOut(from: () => Address): void {
	$effect(() => {
		if (session.status === 'unknown' || session.isSignedIn || underWay) return;
		const url = untrack(from);
		if (session.signOutUnconfirmed && saysUnconfirmed(url)) return;
		const to = afterSignOut(url, true);
		// eslint-disable-next-line svelte/no-navigation-without-resolve -- afterSignOut() gives a path of the app
		void goto(session.signOutUnconfirmed ? to.unconfirmed : to.confirmed, { replaceState: true });
	});
}
