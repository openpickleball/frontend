<script lang="ts">
	import {
		CHART_CLASSES,
		CHART_TONES,
		ChartBar,
		ChartFrame,
		scaleLinear
	} from '#lib/ui/chart/index.js';
	import type { CountRow } from './match-charts.js';

	/**
	 * Rounded counts, or a rate per group, as horizontal bars (frontend#793): the label, the bar, then
	 * the value in words at its end. A row with no value has only its words, so "Fewer than 10" never
	 * looks like zero or like a known number. There is no scale, because the words carry it. The
	 * drawing is hidden from screen readers: the table under it has the same words, so the bars take
	 * no focus and no pointer.
	 */
	let {
		caption,
		rows
	}: {
		/** What the chart shows. */
		caption: string;
		rows: readonly CountRow[];
	} = $props();

	const BAR = 16;
	let width = $state(0);
	// One rem in pixels, read from the page: the words grow with the text size (frontend#829), so
	// the room for them does too.
	let rem = $state(16);

	const line = $derived(rem * 1.25);
	// Too narrow for the words and a bar side by side, as with large text on a phone.
	const stacked = $derived(width < rem * 14);
	// Room for the longest words: "40% to 50%" with the gap after it, and "12,340 or more" with the
	// gap before it.
	const barLeft = $derived(stacked ? 0 : rem * 5.5);
	const barRoom = $derived(stacked ? width : Math.max(0, width - barLeft - rem * 7));
	const rowHeight = $derived(stacked ? line * 2 + BAR + 20 : Math.max(line, BAR) + 8);
	// Never less than 1 at full length, so a rate is drawn on a scale of 0 to 100%.
	const xOf = $derived(
		scaleLinear([0, Math.max(1, ...rows.map((row) => row.value ?? 0))], [0, barRoom])
	);
	const height = $derived(rowHeight * rows.length);
	const TEXT = 'text-sm';
</script>

<div class="relative grid min-w-0">
	<!-- One rem wide, to read the text size from. -->
	<span class="invisible absolute w-4" aria-hidden="true" bind:clientWidth={rem}></span>
	<ChartFrame
		caption={`Chart: ${caption}. The table under See the numbers has every value.`}
		{height}
		pad={{ top: 0, right: 0, bottom: 0, left: 0 }}
		bind:width
		data-testid="count-bars"
	>
		{#each rows as row, index (row.key)}
			{const top = $derived(rowHeight * index)}
			{const middle = $derived(top + rowHeight / 2)}
			{const bar = $derived(row.value === null ? 0 : xOf(row.value))}
			<g data-testid="count-row">
				<text
					x={0}
					y={stacked ? top + line / 2 : middle}
					dominant-baseline="central"
					class={[CHART_CLASSES.label, TEXT]}
				>
					{row.label}
				</text>
				<text
					x={stacked ? 0 : barLeft + (bar > 0 ? bar + 8 : 0)}
					y={stacked ? top + line * 1.5 : middle}
					dominant-baseline="central"
					class={[CHART_TONES.neutral.fill, TEXT]}
				>
					{row.text}
				</text>
				{#if row.value !== null}
					<ChartBar
						x={barLeft}
						y={stacked ? top + line * 2 + 4 : middle - BAR / 2}
						width={bar}
						height={BAR}
						tone={row.current ? 'subtle' : 'neutral'}
					/>
				{/if}
			</g>
		{/each}
	</ChartFrame>
</div>
