<script lang="ts">
	import CircleCheckIcon from '@lucide/svelte/icons/circle-check';
	import { Alert, AlertDescription, AlertTitle } from '#lib/ui/alert/index.js';
	import type { Done } from '../list-page.svelte.js';

	/**
	 * What the last change did. Each `done.count` is a new message, so a screen reader reads it
	 * again. `ref` is the element that focus goes to.
	 */
	let { done, ref = $bindable(null) }: { done: Done | null; ref?: HTMLDivElement | null } =
		$props();
</script>

{#key done?.count}
	{#if done}
		<!-- Focus scrolls here, so leave room for the sticky top bar. -->
		<div
			bind:this={ref}
			tabindex="-1"
			class="my-8 max-w-md scroll-mt-(--header-height) outline-none"
		>
			<Alert variant="success" class="wrap-anywhere">
				<CircleCheckIcon aria-hidden="true" />
				<AlertTitle>{done.title}</AlertTitle>
				{#if done.text}<AlertDescription>{done.text}</AlertDescription>{/if}
			</Alert>
		</div>
	{/if}
{/key}
