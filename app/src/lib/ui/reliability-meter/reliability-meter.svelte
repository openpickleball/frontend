<script lang="ts">
	import { cn } from '#lib/ui/utils.js';
	import { LEVEL_LABELS, LEVEL_STEPS, type ReliabilityLevel } from './level.js';

	/**
	 * A reliability level as three small steps with its name in words. One, two or three steps are
	 * filled, and the color follows the level, which the words say too, so color is never the only
	 * sign. The steps are decorative: the whole meter is one image named "Reliability: Building".
	 * Our own code: no shadcn-svelte part draws a meter, and a native <meter> does not style alike
	 * in Chromium and WebKit. It shows the level the backend sent, never one worked out here.
	 */
	let {
		level,
		class: className
	}: {
		/** The backend's `reliability_level`. */
		level: ReliabilityLevel;
		class?: string;
	} = $props();

	const filled = $derived(LEVEL_STEPS[level]);
	const label = $derived(LEVEL_LABELS[level]);
</script>

<span
	role="img"
	aria-label="Reliability: {label}"
	class={cn('inline-flex items-center gap-2 text-sm text-muted', className)}
	data-slot="reliability-meter"
	data-level={level}
>
	<span class="flex shrink-0 gap-1" aria-hidden="true">
		{#each [1, 2, 3] as step (step)}
			<span
				class={[
					'h-2 w-4 rounded-full',
					step > filled ? 'bg-line' : level === 'reliable' ? 'bg-confirmed' : 'bg-warning'
				]}
				data-testid={step <= filled ? 'meter-step-filled' : 'meter-step'}
			></span>
		{/each}
	</span>
	<span class="whitespace-nowrap">{label}</span>
</span>
