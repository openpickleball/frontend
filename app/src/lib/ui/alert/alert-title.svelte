<script lang="ts">
	import { cn, type WithElementRef } from '#lib/ui/utils.js';
	import type { HTMLAttributes } from 'svelte/elements';

	let {
		ref = $bindable(null),
		class: className,
		children,
		...restProps
	}: WithElementRef<HTMLAttributes<HTMLDivElement>> = $props();
</script>

<!-- In a `@container` too narrow for a word beside the icon, as with large text on a phone, the
     words go under it, here and in the description and action (frontend#844, #862). -->
<div
	bind:this={ref}
	data-slot="alert-title"
	class={cn(
		'font-semibold group-has-[>svg]/alert:col-start-2',
		'@max-3xs:group-has-[>svg]/alert:col-span-full @max-3xs:group-has-[>svg]/alert:col-start-1',
		className
	)}
	{...restProps}
>
	{@render children?.()}
</div>
