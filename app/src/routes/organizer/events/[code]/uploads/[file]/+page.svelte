<script lang="ts">
	import { UploadPage } from '#lib/features/organizer/index.js';
	import { leaveOnMembershipLoss } from '../../../../../leave-on-loss.svelte.js';
	import type { PageProps } from './$types';

	let { params }: PageProps = $props();

	leaveOnMembershipLoss();
</script>

<UploadPage code={params.code} file={params.file} />
