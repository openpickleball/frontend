<script lang="ts">
	import { session } from '#lib/features/auth/index.js';
	import { ClubOrganizersPage } from '#lib/features/clubs/index.js';
	import { leaveOnClubLoss } from '../../../leave-on-loss.svelte.js';
	import type { PageProps } from './$types';

	let { params }: PageProps = $props();

	leaveOnClubLoss(() => params.code);
</script>

<!-- The page belongs to one club and one account, so another one gets a new page. -->
{#key `${session.email} ${params.code}`}
	<ClubOrganizersPage code={params.code} />
{/key}
