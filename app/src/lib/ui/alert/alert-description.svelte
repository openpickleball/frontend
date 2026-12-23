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

<div
	bind:this={ref}
	data-slot="alert-description"
	class={cn(
		'text-muted group-has-[>svg]/alert:col-start-2',
		'@max-3xs:group-has-[>svg]/alert:col-span-full @max-3xs:group-has-[>svg]/alert:col-start-1',
		className
	)}
	{...restProps}
>
	{@render children?.()}
</div>
