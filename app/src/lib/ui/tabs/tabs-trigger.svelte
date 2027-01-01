<script lang="ts">
	import { Tabs as TabsPrimitive } from 'bits-ui';
	import { cn } from '#lib/ui/utils.js';

	let {
		ref = $bindable(null),
		class: className,
		...restProps
	}: TabsPrimitive.TriggerProps = $props();
</script>

<!-- The tab that is on has a line under it, so color is not the only sign. High contrast mode draws
     a transparent border, so there the other tabs have none, and the line of the one that is on is
     thicker than the list's. -->
<!-- eslint-disable local/no-arbitrary-tailwind-values -- system colors for high contrast mode (frontend#1040); Tailwind has no classes for them -->
<TabsPrimitive.Trigger
	bind:ref
	data-slot="tabs-trigger"
	class={cn(
		'-mb-px min-h-11 border-b-2 border-transparent text-left text-base font-semibold text-muted transition-colors select-none hover:text-secondary disabled:opacity-50 data-[state=active]:border-secondary data-[state=active]:text-secondary forced-colors:data-[state=active]:border-b-4 forced-colors:data-[state=active]:border-[Highlight] forced-colors:data-[state=inactive]:mb-0 forced-colors:data-[state=inactive]:border-b-0',
		className
	)}
	{...restProps}
/>
<!-- eslint-enable local/no-arbitrary-tailwind-values -->
