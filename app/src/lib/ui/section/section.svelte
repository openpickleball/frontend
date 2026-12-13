<script lang="ts" module>
	/**
	 * The section pattern: 12 above, a line, 4, the title, 4, the content. A form section is a
	 * FieldSet with these classes and a FieldLegend, so it looks like any other section.
	 */
	export const sectionClass = 'mt-12 border-t border-line pt-4';
</script>

<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { HTMLAttributes } from 'svelte/elements';
	import { cn, type WithElementRef } from '#lib/ui/utils.js';

	// Our own code: shadcn-svelte has no section with a heading. Its Card is a boxed panel.
	let {
		ref = $bindable(null),
		title,
		headingId,
		aside,
		info,
		tag,
		tagBelow = false,
		class: className,
		children,
		...restProps
	}: WithElementRef<HTMLAttributes<HTMLElement>> & {
		/** The h2 text. */
		title: string;
		/** The heading id, for links and focus. Generated when left out. */
		headingId?: string;
		/** Something next to the title, such as a count or a link. */
		aside?: Snippet;
		/** An info button right after the title, such as an InfoPopover. */
		info?: Snippet;
		/** A label right after the title, such as the Demonstration badge. */
		tag?: Snippet;
		/** Put the tag on its own line under the title row, so a long title, info button and aside fit on one line. */
		tagBelow?: boolean;
	} = $props();

	const generatedId = $props.id();
	const id = $derived(headingId ?? `${generatedId}-title`);
</script>

<section
	bind:this={ref}
	data-slot="section"
	class={cn(sectionClass, className)}
	aria-labelledby={id}
	{...restProps}
>
	{#snippet heading()}
		{#if info || (tag && !tagBelow)}
			<div class="flex flex-wrap items-center gap-x-3">
				<h2 {id} class="section-title">{title}</h2>
				{@render info?.()}
				{#if !tagBelow}{@render tag?.()}{/if}
			</div>
		{:else}
			<h2 {id} class="section-title">{title}</h2>
		{/if}
	{/snippet}
	{#if aside}
		<!-- justify-between puts the aside at the right end of the title row, and at the left, under
		     the title, when it wraps (a lone item on its own line sits at the start). -->
		<div class="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-2">
			{@render heading()}
			<div>{@render aside()}</div>
		</div>
	{:else}
		{@render heading()}
	{/if}
	{#if tagBelow && tag}
		<div class="mt-2">{@render tag()}</div>
	{/if}
	<div class="mt-4">
		{@render children?.()}
	</div>
</section>
