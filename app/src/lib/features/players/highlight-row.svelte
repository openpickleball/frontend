<script lang="ts">
	import ChevronRightIcon from '@lucide/svelte/icons/chevron-right';
	import { resolve } from '$app/paths';
	import { Item, ItemActions, ItemContent, ItemTitle } from '#lib/ui/item/index.js';
	import { opponentNames } from './highlights.js';
	import type { HighlightMatch } from './types.js';

	/**
	 * One match in "Highlights" (frontend#799): who you played against, then the date and one figure.
	 * The whole row opens the match. Not `PlayerRow`, which is about one player.
	 */
	let {
		match,
		text,
		id
	}: {
		match: HighlightMatch;
		/** The date and the figure. */
		text: string;
		id?: string;
	} = $props();
</script>

<li>
	<Item>
		{#snippet child({ props })}
			<a {id} href={resolve('/matches/[code]', { code: match.code })} {...props}>
				<ItemContent>
					<ItemTitle>{opponentNames(match)}</ItemTitle>
					<p class="text-sm text-muted tabular-nums">{text}</p>
				</ItemContent>
				<ItemActions><ChevronRightIcon aria-hidden="true" /></ItemActions>
			</a>
		{/snippet}
	</Item>
</li>
