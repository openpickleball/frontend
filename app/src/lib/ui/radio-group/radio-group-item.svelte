<script lang="ts">
	import { RadioGroup as RadioGroupPrimitive } from 'bits-ui';
	import { cn } from '#lib/ui/utils.js';

	let {
		ref = $bindable(null),
		class: className,
		...restProps
	}: RadioGroupPrimitive.ItemProps = $props();
</script>

<!--
	A pill with its label inside. The checked pill is filled. Focus uses the one focus ring.
	Pills go onto a second line first, and a label wraps only when it is wider than the track.
	High contrast mode drops the fill, so the checked pill takes the system's selection colors. It
	needs forced-color-adjust-none, or the browser paints a plate of the page color behind the label.
-->
<!-- eslint-disable local/no-arbitrary-tailwind-values -- system colors for high contrast mode (frontend#1040); Tailwind has no classes for them -->
<RadioGroupPrimitive.Item
	bind:ref
	data-slot="radio-group-item"
	class={cn(
		'flex min-h-11 cursor-pointer max-w-full items-center rounded-full px-4 text-left text-base font-semibold text-muted transition-colors outline-none select-none hover:text-secondary focus-visible:focus-ring disabled:cursor-not-allowed disabled:opacity-45 data-[state=checked]:bg-secondary data-[state=checked]:text-primary data-[state=checked]:hover:text-primary forced-colors:data-[state=checked]:bg-[Highlight] forced-colors:data-[state=checked]:text-[HighlightText] forced-colors:data-[state=checked]:forced-color-adjust-none forced-colors:data-[state=checked]:hover:text-[HighlightText]',
		className
	)}
	{...restProps}
/>
<!-- eslint-enable local/no-arbitrary-tailwind-values -->
