<script lang="ts">
	import { onDestroy } from 'svelte';
	import { invalidateAll } from '$app/navigation';
	import { session } from '#lib/features/auth/index.js';
	import { VerificationPage } from '#lib/features/organizer/index.js';
	import type { PageProps } from './$types';

	let { params }: PageProps = $props();

	// A read of the memberships (after a refusal, say) that finds none takes the page away: the
	// load runs again and answers not found. Once per loss, as on `/organizer`. A read that
	// failed is not a loss while the page holds content for the account signed in: running the
	// load again could answer not found and unmount an upload on its way, so the page waits for a
	// read that succeeds. After the account changed in place the page holds nothing for the new
	// one, so a failed read runs the load again, which reads once more and then decides.
	let reloaded = false;
	/**
	 * The member account the page holds content for: none at mount unless the memberships are
	 * known, since the account may have changed in place after the load. Once the account leaves,
	 * the page holds nothing, even if the same account comes back in place.
	 */
	let shownFor = session.isOrganizer ? session.email : null;
	onDestroy(session.onLeaveSignedIn(() => (shownFor = null)));
	$effect(() => {
		const holdsContent = session.email === shownFor;
		if (session.isOrganizer) {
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
</script>

<VerificationPage code={params.code} />
