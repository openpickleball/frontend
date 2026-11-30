<script lang="ts">
	import { Dialog as SheetPrimitive } from 'bits-ui';
	import { cn } from '#lib/ui/utils.js';

	let {
		ref = $bindable(null),
		class: className,
		...restProps
	}: SheetPrimitive.TitleProps = $props();
</script>

<!-- An h2, styled as a section title. -->
<SheetPrimitive.Title
	bind:ref
	data-slot="sheet-title"
	class={cn('section-title', className)}
	{...restProps}
/>
