<script lang="ts">
	import { VerificationPage } from '#lib/features/organizer/index.js';
	import { leaveOnMembershipLoss } from '../../../leave-on-loss.svelte.js';
	import type { PageProps } from './$types';

	let { params }: PageProps = $props();

	leaveOnMembershipLoss(() => params.code);
</script>

<VerificationPage code={params.code} />
