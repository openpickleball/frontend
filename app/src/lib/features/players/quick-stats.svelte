<script lang="ts">
	import ArrowRightIcon from '@lucide/svelte/icons/arrow-right';
	import { Button } from '#lib/ui/button/index.js';
	import type { PlayerStatsView } from './stats.svelte.js';

	/**
	 * The link to the Insights page, under the rating tiles on a profile. The record under each
	 * tile ("Played N · Won N · Lost N") is `RecordLine`. With no stats to show (a 404, which the
	 * backend sends for a private player alike), nothing.
	 */
	let {
		view,
		href
	}: {
		/** The stats. The parent owns it and loads it. */
		view: PlayerStatsView;
		/** The page with the player's ratings history and stats. */
		href: string;
	} = $props();
</script>

{#if view.status === 'ready'}
	<div class="mt-8 grid justify-items-start">
		<Button variant="link" {href} class="-ml-1">
			Insights
			<ArrowRightIcon aria-hidden="true" />
		</Button>
	</div>
{/if}
