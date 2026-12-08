<script lang="ts">
	import { DropdownMenu as DropdownMenuPrimitive } from 'bits-ui';
	import { cn } from '#lib/ui/utils.js';

	let {
		ref = $bindable(null),
		class: className,
		...restProps
	}: DropdownMenuPrimitive.ItemProps = $props();
</script>

<DropdownMenuPrimitive.Item
	bind:ref
	data-slot="dropdown-menu-item"
	class={cn(
		'group/dropdown-menu-item flex w-full cursor-default items-center gap-3 rounded-full px-3.5 py-2.5 text-left text-base text-muted outline-none select-none data-disabled:pointer-events-none data-disabled:opacity-50 data-highlighted:bg-sidebar-accent data-highlighted:text-sidebar-accent-foreground data-current:bg-sidebar-accent data-current:font-semibold data-current:text-sidebar-accent-foreground [&_svg]:pointer-events-none [&_svg]:size-5 [&_svg]:shrink-0',
		className
	)}
	{...restProps}
/>
