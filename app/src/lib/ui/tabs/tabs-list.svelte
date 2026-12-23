<script lang="ts">
	import { Tabs as TabsPrimitive } from 'bits-ui';
	import { cn } from '#lib/ui/utils.js';

	let { ref = $bindable(null), class: className, ...restProps }: TabsPrimitive.ListProps = $props();
</script>

<!-- Restyled to our tokens: names over a line, not the pills of a segmented control, because a tab
     changes what is under it and picks no value. The names wrap where they don't fit. -->
<TabsPrimitive.List
	bind:ref
	data-slot="tabs-list"
	class={cn('flex flex-wrap gap-x-6 border-b border-line', className)}
	{...restProps}
/>
