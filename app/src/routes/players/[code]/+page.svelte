<script lang="ts">
	import { PlayerProfile } from '#lib/features/players/index.js';
	import type { PageProps } from './$types';

	let { params }: PageProps = $props();
</script>

<PlayerProfile code={params.code} />
