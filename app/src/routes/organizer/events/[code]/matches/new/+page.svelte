<script lang="ts">
	import { EventMatchAddPage } from '#lib/features/organizer/index.js';
	import { leaveOnMembershipLoss } from '../../../../../leave-on-loss.svelte.js';
	import type { PageProps } from './$types';

	let { params }: PageProps = $props();

	leaveOnMembershipLoss();
</script>

<EventMatchAddPage code={params.code} />
