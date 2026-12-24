<script lang="ts">
	import { ItemGroup } from '#lib/ui/item/index.js';
	import PlayerRow, { type PlayerRowRating } from './player-row.svelte';

	let props: {
		code: string | null;
		name: string;
		href?: string;
		record?: { matchesPlayed: number; wins: number; losses: number };
		rank?: number;
		place?: string;
		you?: boolean;
		ratings?: PlayerRowRating[];
		note?: string;
	} = $props();
</script>

<ItemGroup>
	<PlayerRow {...props} />
</ItemGroup>
