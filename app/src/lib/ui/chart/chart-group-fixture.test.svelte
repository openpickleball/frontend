<script lang="ts">
	import { ChartGroup, type ChartState } from './index.js';
	import type { ComponentProps } from 'svelte';

	/** A made-up chart group built from the shared parts, as one question on Insights would be. */
	let {
		state,
		unlock,
		how,
		note,
		figures = false,
		action = false,
		titled = true
	}: {
		state: ChartState;
		unlock?: ComponentProps<typeof ChartGroup>['unlock'];
		how?: string;
		note?: string;
		/** Figures and no chart, so no summary and no table. */
		figures?: boolean;
		/** A button at the end of the title row. */
		action?: boolean;
		/** False when the section's own title is enough. */
		titled?: boolean;
	} = $props();
</script>

{#snippet share()}<button type="button">Share</button>{/snippet}

<ChartGroup
	title={titled ? 'Matches by month' : undefined}
	{state}
	{...figures
		? {}
		: {
				summary: 'Made-up matches by month, 3 in September.',
				caption: 'Made-up matches by month',
				columns: [
					{ key: 'month', label: 'Month' },
					{ key: 'matches', label: 'Matches', align: 'end' as const }
				],
				rows: [{ key: 'sep', cells: ['Sep 2026', '3'] }]
			}}
	{how}
	{unlock}
	{note}
	action={action ? share : undefined}
>
	<div data-testid="made-up-chart">A made-up chart</div>
</ChartGroup>
