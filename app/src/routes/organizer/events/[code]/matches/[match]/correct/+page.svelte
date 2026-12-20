<script lang="ts">
	import { EventMatchCorrectPage } from '#lib/features/organizer/index.js';
	import { leaveOnMembershipLoss } from '../../../../../../leave-on-loss.svelte.js';
	import type { PageProps } from './$types';

	let { params }: PageProps = $props();

	leaveOnMembershipLoss();
</script>

<EventMatchCorrectPage code={params.code} match={params.match} />
