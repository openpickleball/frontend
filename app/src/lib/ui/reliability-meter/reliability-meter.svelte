<script lang="ts">
	import { cn } from '#lib/ui/utils.js';
	import { isReliable, roundReliability } from './level.js';

	/**
	 * A reliability as a small bar with its level in words. The fill's length is the value, and
	 * its color the level, which the words say too, so color is never the only sign. The bar is
	 * decorative: the whole meter is one image named "Reliability 63 out of 100, reliable".
	 * Our own code: no shadcn-svelte part draws a meter, and a native <meter> does not style
	 * alike in Chromium and WebKit. An SVG sets the width as an attribute, so the content
	 * security policy, which allows no inline style, is not involved.
	 */
	let {
		value,
		class: className
	}: {
		/** The backend's reliability, 0 to 100. Rounded once; only the drawing is kept in range. */
		value: number;
		class?: string;
	} = $props();

	// Rounded once: the number, the fill and the level all use the same whole number.
	const shown = $derived(roundReliability(value));
	const reliable = $derived(isReliable(shown));
	const width = $derived(Math.min(100, Math.max(0, shown)));
	const name = $derived(
		`Reliability ${shown} out of 100, ${reliable ? 'reliable' : 'not yet reliable'}`
	);
</script>

<span
	role="img"
	aria-label={name}
	class={cn('inline-flex items-center gap-2 text-sm text-muted', className)}
	data-slot="reliability-meter"
>
	<svg class="h-2 w-12 shrink-0 overflow-visible" aria-hidden="true">
		<rect class="fill-line" width="100%" height="100%" rx="4" />
		<rect
			class={reliable ? 'fill-confirmed' : 'fill-warning'}
			width="{width}%"
			height="100%"
			rx="4"
			data-testid="meter-fill"
		/>
	</svg>
	<span class="whitespace-nowrap">{shown} · {reliable ? 'Reliable' : 'Not yet reliable'}</span>
</span>
