<script lang="ts">
	import { resolve } from '$app/paths';
	import ChevronRight from '@lucide/svelte/icons/chevron-right';
	import { ROUTES } from '#lib/domain/index.js';

	/**
	 * The first row on Notifications while matches need the player: how many, linking to the Needs
	 * you list. It is a row like the notifications below it, with no unread dot, and it is gone at
	 * 0. The route passes the count from the Needs you list, because notifications and matches
	 * stay separate features.
	 */
	let { count }: { count: number } = $props();

	const text = $derived(
		count === 1 ? '1 match needs your attention' : `${count} matches need your attention`
	);
</script>

{#if count >= 1}
	<a
		href="{resolve(ROUTES.matches)}?show=needs-you"
		class="group -mx-2 mt-8 flex items-center gap-3 rounded-lg border-t border-line px-2 py-4 hover:bg-surface active:bg-surface"
		data-testid="needs-you-row"
	>
		<p class="min-w-0 flex-1 font-semibold text-secondary">{text}</p>
		<ChevronRight
			class="size-4 flex-none text-faint group-hover:text-secondary motion-safe:transition motion-safe:group-hover:translate-x-0.5"
			aria-hidden="true"
		/>
	</a>
{/if}
