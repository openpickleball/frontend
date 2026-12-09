<script lang="ts">
	import { Avatar, AvatarFallback, AvatarImage } from '#lib/ui/avatar/index.js';
	import { initials } from './player-profile.svelte.js';
	import type { Picture } from './types.js';

	let {
		name,
		titleId,
		place = '',
		divisionAge = '',
		pageName,
		compact = false,
		picture = null
	}: {
		name: string;
		titleId: string;
		/** City and region, only what the viewer is shown. */
		place?: string;
		/** Gender division and age group, only what the viewer is shown. */
		divisionAge?: string;
		/** On a subpage, the small label above the name: "Insights", "Rating history". */
		pageName?: string;
		/** The subpage size: a smaller avatar and place and division on one line. */
		compact?: boolean;
		/** The picture the API sent, or null for the initials. The small size fits every header. */
		picture?: Picture | null;
	} = $props();
</script>

<div class="flex items-center gap-4 pt-4">
	<!--
		The name is right next to it, so the picture or initials say nothing more to a screen reader.
		The initials also show while the picture loads and when it fails to load.
	-->
	<!-- A new Avatar per picture: bits-ui would keep an old "loaded" and hide the initials. -->
	{#key picture?.small}
		<Avatar class={compact ? 'size-12' : 'size-16'} aria-hidden="true">
			{#if picture}
				<AvatarImage src={picture.small} alt="" />
			{/if}
			<AvatarFallback class={compact ? 'text-base' : 'text-xl'}>{initials(name)}</AvatarFallback>
		</Avatar>
	{/key}
	<div class="grid min-w-0 gap-1">
		{#if pageName}
			<p class="label">{pageName}</p>
		{/if}
		<h1 id={titleId} tabindex="-1" class="page-title outline-none">{name}</h1>
		{#if place}
			<p class="text-muted wrap-anywhere" data-testid="player-place">{place}</p>
		{/if}
		{#if divisionAge}
			<p class="text-muted wrap-anywhere" data-testid="player-division-age">{divisionAge}</p>
		{/if}
	</div>
</div>
