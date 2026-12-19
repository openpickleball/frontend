<script lang="ts">
	import { EventMatchPage } from '#lib/features/organizer/index.js';
	import { leaveOnMembershipLoss } from '../../../../../leave-on-loss.svelte.js';
	import type { PageProps } from './$types';

	let { params }: PageProps = $props();

	leaveOnMembershipLoss();
</script>

<EventMatchPage code={params.code} match={params.match} />
