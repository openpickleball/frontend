<script lang="ts">
	import CopyIcon from '@lucide/svelte/icons/copy';
	import ShareIcon from '@lucide/svelte/icons/share';
	import type { Snippet } from 'svelte';
	import { Button } from '#lib/ui/button/index.js';
	import { ShareOrCopy } from '#lib/ui/share-or-copy.svelte.js';
	import { SHARE_CLUB_TEXT, clubLink } from '../copy.js';

	/** Share the club's link, or copy it. `before` and `children` are more buttons in the same row. */
	let { code, before, children }: { code: string; before?: Snippet; children?: Snippet } = $props();

	const link = new ShareOrCopy({
		data: () => ({ text: SHARE_CLUB_TEXT, url: clubLink(code) }),
		copied: ({ url }) => url,
		menuFailed: "We couldn't open the share menu. Copy the link instead.",
		copyFailed: "Couldn't copy. Select the link and copy it by hand."
	});
</script>

<div class="relative grid gap-2">
	<div class="flex flex-wrap gap-3">
		{@render before?.()}
		<Button variant="outline" onclick={() => void link.press()} aria-disabled={link.sharing}>
			{#if link.menuFailed}
				<CopyIcon aria-hidden="true" />Copy link
			{:else}
				<ShareIcon aria-hidden="true" />Share
			{/if}
		</Button>
		{@render children?.()}
	</div>
	{#if link.problem}
		<p role="alert" class="max-w-md text-sm text-danger">{link.problem}</p>
	{/if}
	{#if link.byHand}
		<p class="text-sm break-all text-secondary select-all">{link.byHand}</p>
	{/if}
	<!-- Here from the start, so a screen reader hears what is put in it. Out of the flow while empty. -->
	<p role="status" data-testid="share-status" class="text-sm text-secondary empty:absolute">
		{#if link.copied}Link copied.{/if}
	</p>
</div>
