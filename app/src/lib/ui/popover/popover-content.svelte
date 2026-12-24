<script lang="ts">
	import { Popover as PopoverPrimitive } from 'bits-ui';
	import { cn, type WithoutChildrenOrChild } from '#lib/ui/utils.js';
	import PopoverPortal from './popover-portal.svelte';
	import type { ComponentProps } from 'svelte';

	let {
		ref = $bindable(null),
		class: className,
		sideOffset = 4,
		align = 'center',
		collisionPadding = 16,
		portalProps,
		...restProps
	}: PopoverPrimitive.ContentProps & {
		portalProps?: WithoutChildrenOrChild<ComponentProps<typeof PopoverPortal>>;
	} = $props();
</script>

<!--
	Restyled to our tokens: a raised panel like the combobox list, fading in like the dialogs.
	collisionPadding keeps it 16px off the screen edge on a phone. The max width keeps it there with
	large text too: w-72 is in rem, so it is 576px wide at 200% (frontend#911).
-->
<PopoverPortal {...portalProps}>
	<PopoverPrimitive.Content
		bind:ref
		data-slot="popover-content"
		{sideOffset}
		{align}
		{collisionPadding}
		class={cn(
			'z-50 grid w-72 max-w-(--bits-popover-content-available-width) gap-2 rounded-2xl border border-field bg-surface p-4 text-base text-secondary shadow-lg outline-none data-[state=open]:animate-fade-in',
			className
		)}
		{...restProps}
	/>
</PopoverPortal>
