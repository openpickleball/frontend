<script lang="ts">
	import { Badge, type BadgeVariant } from '#lib/ui/badge/index.js';
	import type { MatchTag } from '../format.js';

	/**
	 * A match's tag (`matchTag`): in its row and at the top of its page. A tag that asks something of
	 * the player uses the warning color.
	 */
	let { tags, class: className }: { tags: readonly MatchTag[]; class?: string } = $props();

	function variantOf(tag: MatchTag): BadgeVariant {
		if (tag.tone === 'action') return 'warning';
		if (tag.tone === 'held') return 'neutral';
		if (tag.tone === 'waiting') return 'pending';
		return tag.tone;
	}
</script>

<div class={['flex min-w-0 flex-wrap items-center gap-2', className]} data-testid="match-tags">
	{#each tags as tag (tag.label)}
		<!-- At large text a long tag wraps inside the column instead of widening the page
			(frontend#764). It is one line, 24px high, whenever it fits, as before. -->
		<Badge
			variant={variantOf(tag)}
			data-tone={tag.tone}
			class="h-auto min-h-6 max-w-full shrink whitespace-normal wrap-anywhere @max-3xs:gap-1 @max-3xs:rounded-2xl @max-3xs:px-1.5 @max-3xs:before:shrink-0"
		>
			{tag.label}
		</Badge>
	{/each}
</div>
