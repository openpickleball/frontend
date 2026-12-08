<script lang="ts">
	import { ItemGroup } from '#lib/ui/item/index.js';
	import PlayerRow, { type PlayerRowRating } from './player-row.svelte';

	let props: {
		code: string;
		name: string;
		rank?: number;
		place?: string;
		note?: string;
		ratings?: PlayerRowRating[];
	} = $props();
</script>

<ItemGroup>
	<PlayerRow {...props} />
</ItemGroup>
