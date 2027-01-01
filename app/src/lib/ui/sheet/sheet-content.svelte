<script lang="ts" module>
	export type Side = 'top' | 'right' | 'bottom' | 'left';
</script>

<script lang="ts">
	import { Dialog as SheetPrimitive } from 'bits-ui';
	import XIcon from '@lucide/svelte/icons/x';
	import { Button } from '#lib/ui/button/index.js';
	import { cn, type WithoutChildrenOrChild } from '#lib/ui/utils.js';
	import SheetOverlay from './sheet-overlay.svelte';
	import SheetPortal from './sheet-portal.svelte';
	import type { ComponentProps, Snippet } from 'svelte';

	// Restyled to the site tokens, like ui/dialog: the page background, a line on the open edge, the
	// site gutter clear of notches and the home indicator. It only fades in (animate-fade-in in
	// layout.css), so reduced motion gets no motion. No slide, which would need tw-animate-css.
	let {
		ref = $bindable(null),
		class: className,
		side = 'right',
		showCloseButton = true,
		portalProps,
		children,
		...restProps
	}: WithoutChildrenOrChild<SheetPrimitive.ContentProps> & {
		portalProps?: WithoutChildrenOrChild<ComponentProps<typeof SheetPortal>>;
		side?: Side;
		showCloseButton?: boolean;
		children: Snippet;
	} = $props();
</script>

<SheetPortal {...portalProps}>
	<SheetOverlay />
	<SheetPrimitive.Content
		bind:ref
		data-slot="sheet-content"
		data-side={side}
		class={cn(
			'fixed z-50 flex flex-col gap-4 border-line bg-primary pt-4 pr-[max(var(--spacing-gutter),env(safe-area-inset-right))] pb-[calc(32px+env(safe-area-inset-bottom))] pl-[max(var(--spacing-gutter),env(safe-area-inset-left))] text-secondary outline-none data-[state=open]:animate-fade-in',
			'data-[side=bottom]:inset-x-0 data-[side=bottom]:bottom-0 data-[side=bottom]:border-t',
			'data-[side=top]:inset-x-0 data-[side=top]:top-0 data-[side=top]:border-b',
			'data-[side=left]:inset-y-0 data-[side=left]:left-0 data-[side=left]:w-3/4 data-[side=left]:max-w-xs data-[side=left]:border-r',
			'data-[side=right]:inset-y-0 data-[side=right]:right-0 data-[side=right]:w-3/4 data-[side=right]:max-w-xs data-[side=right]:border-l',
			// Not a data-[side=bottom] variant, which a caller's own maximum height could not replace.
			side === 'bottom' && 'max-h-svh overflow-y-auto',
			className
		)}
		{...restProps}
	>
		{@render children?.()}
		{#if showCloseButton}
			<SheetPrimitive.Close data-slot="sheet-close">
				{#snippet child({ props })}
					<!-- A 44px target in line with the header (min-h-11), its icon on the gutter like the theme toggle's. -->
					<Button
						variant="ghost"
						size="icon"
						class="absolute top-4 right-[calc(max(var(--spacing-gutter),env(safe-area-inset-right))-12px)] size-11 text-muted hover:text-secondary"
						{...props}
					>
						<XIcon class="size-5" aria-hidden="true" />
						<span class="sr-only">Close</span>
					</Button>
				{/snippet}
			</SheetPrimitive.Close>
		{/if}
	</SheetPrimitive.Content>
</SheetPortal>
