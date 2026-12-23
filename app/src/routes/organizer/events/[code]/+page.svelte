<script lang="ts">
	import { EventMatches, EventPage, EventUploads } from '#lib/features/organizer/index.js';
	import { leaveOnMembershipLoss } from '../../../leave-on-loss.svelte.js';
	import type { PageProps } from './$types';

	let { params }: PageProps = $props();

	leaveOnMembershipLoss();
</script>

<EventPage code={params.code}>
	{#snippet matches(event)}
		<EventUploads {event} />
		<EventMatches {event} />
	{/snippet}
</EventPage>
