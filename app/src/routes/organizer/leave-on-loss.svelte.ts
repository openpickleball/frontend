import { onDestroy } from 'svelte';
import { invalidateAll } from '$app/navigation';
import { session } from '#lib/features/auth/index.js';

/**
 * For the pages about one Event or one organizer, called while the page initializes: takes the page
 * away when the account turns out to have no membership. `organizer` gives the code of the page's
 * organizer: then only that membership counts.
 *
 * A read of the memberships (after a refusal, say) that finds it gone runs the load again, which
 * answers not found. Once per loss, as on `/organizer`. A read that failed is not a loss while the
 * page holds content for the account signed in: running the load again could answer not found and
 * unmount an upload on its way, so the page waits for a read that succeeds. After the account
 * changed in place the page holds nothing for the new one, so a failed read runs the load again,
 * which reads once more and then decides.
 */
export function leaveOnMembershipLoss(organizer?: () => string): void {
	const isMember = () => (organizer ? session.isMemberOf(organizer()) : session.isOrganizer);
	let reloaded = false;
	/**
	 * The member account the page holds content for: none at mount unless the memberships are
	 * known, since the account may have changed in place after the load. Once the account leaves,
	 * the page holds nothing, even if the same account comes back in place.
	 */
	let shownFor = isMember() ? session.email : null;
	onDestroy(session.onLeaveSignedIn(() => (shownFor = null)));
	$effect(() => {
		const holdsContent = session.email === shownFor;
		if (isMember()) {
			reloaded = false;
			shownFor = session.email;
		} else if (
			session.organizers !== null &&
			!(session.organizersFailed && holdsContent) &&
			!reloaded
		) {
			reloaded = true;
			void invalidateAll();
		}
	});
}
