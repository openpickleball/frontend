<script lang="ts">
	import { cn, type WithElementRef } from '#lib/ui/utils.js';
	import type { HTMLAttributes } from 'svelte/elements';

	let {
		ref = $bindable(null),
		class: className,
		children,
		...restProps
	}: WithElementRef<HTMLAttributes<HTMLDivElement>> = $props();
</script>

<!-- At least as tall as the close button, with room on the right for it. -->
<div
	bind:this={ref}
	data-slot="sheet-header"
	class={cn('flex min-h-11 flex-col justify-center gap-1 pr-12', className)}
	{...restProps}
>
	{@render children?.()}
</div>
