<script lang="ts">
	import { cn, type WithElementRef } from '#lib/ui/utils.js';
	import type { HTMLFieldsetAttributes } from 'svelte/elements';

	let {
		ref = $bindable(null),
		class: className,
		children,
		...restProps
	}: WithElementRef<HTMLFieldsetAttributes> = $props();
</script>

<!-- Groups related controls under a FieldLegend. `min-w-0`: a browser keeps a fieldset as wide as
     its widest child otherwise, which scrolls the page sideways at large text (frontend#844). -->
<fieldset
	bind:this={ref}
	data-slot="field-set"
	class={cn('grid min-w-0 gap-2', className)}
	{...restProps}
>
	{@render children?.()}
</fieldset>
