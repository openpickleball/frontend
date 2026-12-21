<script lang="ts">
	import { ChartSection, type ChartColumn, type ChartRow, type ChartState } from './index.js';
	import type { ComponentProps } from 'svelte';

	/** A made-up chart section built from the shared parts, as a chart on Insights would be. */
	let {
		state,
		unlock,
		how,
		drawSparse = false
	}: {
		state: ChartState;
		unlock?: ComponentProps<typeof ChartSection>['unlock'];
		how?: string;
		drawSparse?: boolean;
	} = $props();

	const columns: ChartColumn[] = [
		{ key: 'month', label: 'Month' },
		{ key: 'matches', label: 'Matches', align: 'end' }
	];
	const rows: ChartRow[] = [
		{ key: 'sep', cells: ['Sep 2026', '3'] },
		{ key: 'oct', cells: ['Oct 2026', '0'] }
	];
</script>

{#snippet chart()}
	<div data-testid="made-up-chart">A made-up chart</div>
{/snippet}

<ChartSection
	title="Matches by month"
	{state}
	summary="Made-up matches by month, 3 in September."
	caption="Made-up matches by month"
	{columns}
	{rows}
	{how}
	{unlock}
	children={state === 'full' || drawSparse ? chart : undefined}
/>
