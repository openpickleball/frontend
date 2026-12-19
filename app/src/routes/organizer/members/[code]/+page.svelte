<script lang="ts">
	import { session } from '#lib/features/auth/index.js';
	import { MembersPage } from '#lib/features/organizer/index.js';
	import { leaveOnMembershipLoss } from '../../../leave-on-loss.svelte.js';
	import type { PageProps } from './$types';

	let { params }: PageProps = $props();

	leaveOnMembershipLoss(() => params.code);
</script>

<!-- The page belongs to one organizer and one account, so another one gets a new page. -->
{#key `${session.email} ${params.code}`}
	<MembersPage code={params.code} />
{/key}
