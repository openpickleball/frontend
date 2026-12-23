<script lang="ts">
	import { Tabs as TabsPrimitive } from 'bits-ui';
	import { cn } from '#lib/ui/utils.js';

	let {
		ref = $bindable(null),
		class: className,
		...restProps
	}: TabsPrimitive.TriggerProps = $props();
</script>

<!-- The tab that is on has a line under it, so color is not the only sign. -->
<TabsPrimitive.Trigger
	bind:ref
	data-slot="tabs-trigger"
	class={cn(
		'-mb-px min-h-11 border-b-2 border-transparent text-left text-base font-semibold text-muted transition-colors select-none hover:text-secondary disabled:opacity-50 data-[state=active]:border-secondary data-[state=active]:text-secondary',
		className
	)}
	{...restProps}
/>
