<script lang="ts">
	import { cn, type WithElementRef } from '#lib/ui/utils.js';
	import type { HTMLAttributes } from 'svelte/elements';

	let {
		ref = $bindable(null),
		class: className,
		children,
		...restProps
	}: WithElementRef<HTMLAttributes<HTMLTableRowElement>> = $props();
</script>

<!-- No hover wash: shadcn's bg-muted is a text color in our theme. -->
<tr
	bind:this={ref}
	data-slot="table-row"
	class={cn('border-b border-line', className)}
	{...restProps}
>
	{@render children?.()}
</tr>
