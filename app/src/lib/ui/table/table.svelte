<script lang="ts">
	import { cn, type WithElementRef } from '#lib/ui/utils.js';
	import type { HTMLTableAttributes } from 'svelte/elements';

	let {
		ref = $bindable(null),
		class: className,
		region,
		children,
		...restProps
	}: WithElementRef<HTMLTableAttributes> & {
		/**
		 * Names the scroll box as a region the keyboard can reach, so a table wider than the screen
		 * can be scrolled without a pointer.
		 */
		region?: string;
	} = $props();
</script>

<!-- Restyled to our tokens (#129). A wide table scrolls sideways inside this box, never the page.
     With `region`, the box takes focus so the arrow keys scroll it: a scroll region, not a control. -->
<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
<div
	data-slot="table-container"
	class="relative w-full overflow-x-auto focus-visible:focus-ring"
	role={region ? 'region' : undefined}
	aria-label={region}
	tabindex={region ? 0 : undefined}
>
	<table
		bind:this={ref}
		data-slot="table"
		class={cn('w-full caption-bottom text-base', className)}
		{...restProps}
	>
		{@render children?.()}
	</table>
</div>
