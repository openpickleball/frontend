<script lang="ts">
	import { resolve } from '$app/paths';
	import ChevronRight from '@lucide/svelte/icons/chevron-right';
	import { ROUTES } from '#lib/domain/index.js';

	/**
	 * The first row on Notifications while matches need the player: how many, linking to the Needs
	 * you list. It is a boxed callout with a chevron and no section lines, apart from the notification
	 * list below it, and it is gone at 0. The route passes the count from the Needs you list, because notifications and matches
	 * stay separate features.
	 */
	let {
		count,
		href = `${resolve(ROUTES.matches)}?show=needs-you`
	}: {
		count: number;
		/** The Needs you list's address. The route gives the one under the player. */
		href?: string;
	} = $props();

	const text = $derived(
		count === 1 ? '1 match needs your attention' : `${count} matches need your attention`
	);
</script>

{#if count >= 1}
	<!-- eslint-disable svelte/no-navigation-without-resolve -- the route resolves the address -->
	<a
		{href}
		class="group mt-8 flex items-center gap-3 rounded-lg border border-line px-4 py-4 hover:bg-surface active:bg-surface"
		data-testid="needs-you-row"
	>
		<p class="min-w-0 flex-1 font-semibold text-secondary">{text}</p>
		<ChevronRight
			class="size-4 flex-none text-faint group-hover:text-secondary motion-safe:transition motion-safe:group-hover:translate-x-0.5"
			aria-hidden="true"
		/>
	</a>
	<!-- eslint-enable svelte/no-navigation-without-resolve -->
{/if}
