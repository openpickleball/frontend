import { tick } from 'svelte';
import { goto } from '$app/navigation';
import { resolve } from '$app/paths';
import { navigating, page } from '$app/state';
import { ROUTES } from '#lib/domain/index.js';
import {
	dropMembershipsRead,
	loadAccountState,
	session,
	settledClubs
} from '#lib/features/auth/index.js';
import { looseCode, readMemberships } from './services.js';

/** The pages of one organizer. Each answers not found without its membership. */
const OWN_PAGES: readonly (string | null)[] = [
	'/organizer/verification/[code]',
	ROUTES.organizerMembers,
	ROUTES.organizerPlatforms
];
/** How often it looks again. More than any real chain of navigations. */
const ROUNDS = 5;

const othersThan = (organizer: string) =>
	(session.organizers ?? []).filter((m) => m.organizer !== organizer);

/**
 * Waits until no navigation is under way. On a Back or Forward the browser is on the other entry at
 * once, so a replace then would write over it (as in `sendOn`).
 */
async function settledPage(): Promise<void> {
	while (navigating.to) {
		try {
			await navigating.complete;
		} catch {
			// Another navigation replaced it. That one shows a moment later.
			await new Promise((resolve) => setTimeout(resolve));
		}
	}
}

/**
 * Leaves the page the player is on now when it can't stay without the membership. It looks again
 * after each move: another navigation can overtake it, and arriving on Organize reads the clubs again.
 */
async function leavePage(organizer: string, current: () => boolean): Promise<void> {
	for (let round = 0; round < ROUNDS; round++) {
		await settledPage();
		// Without a membership the clubs decide whether there is an Organize page, as in its load.
		if (othersThan(organizer).length === 0) await settledClubs();
		if (!current()) return;
		if (navigating.to) continue;
		const organize = othersThan(organizer).length > 0 || session.isClubAdmin || session.clubsFailed;
		const own =
			OWN_PAGES.includes(page.route.id) &&
			looseCode(page.params.code ?? '') === looseCode(organizer);
		if (!own && (organize || page.route.id !== ROUTES.organizer)) return;
		await goto(resolve(organize ? ROUTES.organizer : ROUTES.home), { replaceState: true });
		if (!current()) return;
	}
}

/** Reads only the memberships again, and shows them unless the app has newer ones by then. */
async function rereadMemberships(current: () => boolean): Promise<void> {
	const before = session.organizers;
	const all = await readMemberships().catch(() => null);
	if (all && current() && session.organizers === before) session.organizers = all;
}

/**
 * After an organizer is closed, or turns out to be gone: leaves a page that can't stay without the
 * membership, and only then drops it. Dropping it first would show that page as not found. A player
 * on any other page isn't moved. It never throws, because the close is done. False when another
 * account signed in here meanwhile (`current`): then nothing was dropped.
 */
export async function dropClosed(organizer: string, current: () => boolean): Promise<boolean> {
	try {
		await leavePage(organizer, current);
	} catch {
		// The close is done, whatever page shows.
	}
	if (!current()) return false;
	// Whatever a read that is out answers.
	dropMembershipsRead();
	session.organizers = othersThan(organizer);
	// Organize stays only because the clubs could not be read: a read that finds none would take it
	// away. Its Clubs section offers that read.
	const staysUnread =
		page.route.id === ROUTES.organizer && !session.canOrganize && session.clubsFailed;
	if (staysUnread) void rereadMemberships(current);
	else void loadAccountState();
	return true;
}

/** The id of Your organizers on Organize, which takes focus when one of its rows goes. */
export const YOUR_ORGANIZERS_ID = 'your-organizers';

/**
 * After the drop, on Organize: the row that went can have had focus, also in a page the player came
 * back to, where the dialog that sent the close is gone. Puts focus where an ordinary close does, on
 * Your organizers, or on the page's title when the last one went. Not while something else has focus.
 */
export async function focusOrganize(): Promise<void> {
	await tick();
	if (page.route.id !== ROUTES.organizer) return;
	const held = document.activeElement;
	if (held && held !== document.body) return;
	const list = session.isOrganizer ? document.getElementById(YOUR_ORGANIZERS_ID) : null;
	(list ?? document.querySelector('h1'))?.focus();
}
