<script lang="ts" module>
	const SIZE = 20;
	const CENTER = SIZE / 2;
	const STROKE = 4;
	/** A strong ring's empty parts: thinner, so they differ from the filled ones in shape too. */
	const THIN_STROKE = 1.5;
	const RADIUS = (SIZE - STROKE) / 2;
	/** Degrees left open between two parts, so they read as separate without color. */
	const GAP = 30;

	/** A point on the ring, in degrees clockwise from the top. */
	function at(degrees: number): string {
		const angle = ((degrees - 90) * Math.PI) / 180;
		const x = CENTER + RADIUS * Math.cos(angle);
		const y = CENTER + RADIUS * Math.sin(angle);
		return `${x.toFixed(3)} ${y.toFixed(3)}`;
	}

	/** The three equal parts of the ring, clockwise from the top. */
	const PARTS = [0, 120, 240].map(
		(start) => `M${at(start + GAP / 2)}A${RADIUS} ${RADIUS} 0 0 1 ${at(start + 120 - GAP / 2)}`
	);
</script>

<script lang="ts">
	import { cn } from '#lib/ui/utils.js';
	import { LEVEL_LABELS, LEVEL_STEPS, type ReliabilityLevel } from './level.js';

	/**
	 * A reliability level as a small ring in three equal parts with its name in words. One, two or
	 * three parts are filled, and the color follows the level, which the words say too, so color is
	 * never the only sign. The ring is decorative: the whole mark is one image named
	 * "Reliability: Building". Our own code: no shadcn-svelte part draws a ring in parts, and a
	 * native <meter> does not style alike in Chromium and WebKit. It shows the level the backend
	 * sent, never one worked out here. The one exception is Get help in Simple view (frontend#763),
	 * which draws each of the three levels as a fixed legend and shows no player's rating.
	 */
	let {
		level,
		strong = false,
		class: className
	}: {
		/** The backend's `reliability_level`. */
		level: ReliabilityLevel;
		/**
		 * Simple pages only (frontend#764): the empty parts in `faint`, at 3 to 1 or more on the
		 * page in both themes, where `line` is under 2 to 1, and thinner than the filled parts.
		 * `faint` is close to the filled colors (1.14 to 1 against `warning` in the light theme),
		 * so the width tells empty from filled without color. The standard ring keeps `line` and one
		 * width, so it looks as before.
		 */
		strong?: boolean;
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
	<svg viewBox="0 0 {SIZE} {SIZE}" class="size-5 shrink-0" aria-hidden="true">
		{#each PARTS as d, index (index)}
			<path
				{d}
				class={[
					'fill-none',
					index >= filled
						? strong
							? 'stroke-faint'
							: 'stroke-line'
						: level === 'reliable'
							? 'stroke-confirmed'
							: 'stroke-warning'
				]}
				stroke-width={strong && index >= filled ? THIN_STROKE : STROKE}
			/>
		{/each}
	</svg>
	<span class="whitespace-nowrap">{label}</span>
</span>
