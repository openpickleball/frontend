<script lang="ts">
	import { invalidateAll } from '$app/navigation';
	import { session } from '#lib/features/auth/index.js';
	import { ResultsFilePage } from '#lib/features/organizer/index.js';
	import type { PageProps } from './$types';

	let { params }: PageProps = $props();

	// A read of the memberships (after a refusal, say) that finds none takes the page away: the
	// load runs again and answers not found. Once per loss, as on `/organizer`. A read that
	// failed is not a loss: running the load again could answer not found and unmount an upload
	// on its way, so the page waits for a read that succeeds.
	let reloaded = false;
	$effect(() => {
		if (session.isOrganizer) {
			reloaded = false;
		} else if (session.organizers !== null && !session.organizersFailed && !reloaded) {
			reloaded = true;
			void invalidateAll();
		}
	});
</script>

<ResultsFilePage code={params.code} />
