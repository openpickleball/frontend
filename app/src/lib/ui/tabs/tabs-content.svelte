<script lang="ts">
	import { Tabs as TabsPrimitive } from 'bits-ui';
	import { cn } from '#lib/ui/utils.js';
	import { showStart } from './show-start.js';

	let {
		ref = $bindable(null),
		class: className,
		...restProps
	}: TabsPrimitive.ContentProps = $props();

	$effect(() => (ref ? showStart(ref) : undefined));
</script>

<!-- The panel is a tab stop, so the keyboard reaches a list with nothing to focus in it. -->
<TabsPrimitive.Content
	bind:ref
	data-slot="tabs-content"
	class={cn('min-w-0', className)}
	{...restProps}
/>
