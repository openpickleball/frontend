<script lang="ts">
	import { SettleView } from '#lib/features/matches/index.js';
	import type { PageProps } from './$types';

	let { params }: PageProps = $props();
</script>

<div class="pt-4">
	<SettleView code={params.code} />
</div>
