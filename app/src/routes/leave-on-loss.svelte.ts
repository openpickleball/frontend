import { onDestroy } from 'svelte';
import { invalidateAll } from '$app/navigation';
import { session } from '#lib/features/auth/index.js';

/** What a page needs the account to have, and how far the list that says so was read. */
type Role = {
	/** The account has it now. */
	has: () => boolean;
	/** The list was read, or the read failed. */
	known: () => boolean;
	/** The last read of the list failed. */
	failed: () => boolean;
};

/**
 * Takes the page away when the account turns out not to have `role`, called while the page
 * initializes.
 *
 * A read of the list (after a refusal, say) that finds it gone runs the load again, which answers
 * not found. Once per loss, as on `/organizer`. A read that failed is not a loss while the page
 * holds content for the account signed in: running the load again could answer not found and
 * unmount an upload on its way, so the page waits for a read that succeeds. After the account
 * changed in place the page holds nothing for the new one, so a failed read runs the load again,
 * which reads once more and then decides.
 */
function leaveOnLoss({ has, known, failed }: Role): void {
	let reloaded = false;
	/**
	 * The account the page holds content for: none at mount unless it is known to have the role,
	 * since the account may have changed in place after the load. Once the account leaves, the page
	 * holds nothing, even if the same account comes back in place.
	 */
	let shownFor = has() ? session.email : null;
	onDestroy(session.onLeaveSignedIn(() => (shownFor = null)));
	$effect(() => {
		const holdsContent = session.email === shownFor;
		if (has()) {
			reloaded = false;
			shownFor = session.email;
		} else if (known() && !(failed() && holdsContent) && !reloaded) {
			reloaded = true;
			void invalidateAll();
		}
	});
}

/** For the pages about one club: `club` gives its code. */
export function leaveOnClubLoss(club: () => string): void {
	leaveOnLoss({
		has: () => session.isAdminOfClub(club()),
		known: () => session.clubs !== null || session.clubsFailed,
		failed: () => session.clubsFailed
	});
}

/**
 * For the pages about one Event or one organizer. `organizer` gives the code of the page's
 * organizer: then only that membership counts.
 */
export function leaveOnMembershipLoss(organizer?: () => string): void {
	leaveOnLoss({
		has: () => (organizer ? session.isMemberOf(organizer()) : session.isOrganizer),
		known: () => session.organizers !== null,
		failed: () => session.organizersFailed
	});
}
