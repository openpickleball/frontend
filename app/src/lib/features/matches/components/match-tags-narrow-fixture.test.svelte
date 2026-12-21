<script lang="ts">
	import {
		NEEDS_CONFIRMATION_LABEL,
		NEEDS_VOUCH_LABEL,
		ON_HOLD_LABEL,
		WAITING_LABEL
	} from '../format.js';
	import MatchTags from './match-tags.svelte';

	const tags = [
		{ label: NEEDS_VOUCH_LABEL, tone: 'action' },
		{ label: NEEDS_CONFIRMATION_LABEL, tone: 'action' },
		{ label: WAITING_LABEL, tone: 'waiting' },
		{ label: ON_HOLD_LABEL, tone: 'held' }
	] as const;
</script>

<!-- A page's column on a 320px phone: 320px less the 20px gutters. One tag per list, as a page has. -->
<div data-testid="frame" class="grid gap-4 font-body" style="width: 280px">
	{#each tags as tag (tag.label)}
		<MatchTags tags={[tag]} />
	{/each}
</div>
