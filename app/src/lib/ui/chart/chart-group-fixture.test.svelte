<script lang="ts">
	import { ChartGroup, type ChartState } from './index.js';
	import type { ComponentProps } from 'svelte';

	/** A made-up chart group built from the shared parts, as one question on Insights would be. */
	let {
		state,
		unlock,
		how,
		note
	}: {
		state: ChartState;
		unlock?: ComponentProps<typeof ChartGroup>['unlock'];
		how?: string;
		note?: string;
	} = $props();
</script>

<ChartGroup
	title="Matches by month"
	{state}
	summary="Made-up matches by month, 3 in September."
	caption="Made-up matches by month"
	columns={[
		{ key: 'month', label: 'Month' },
		{ key: 'matches', label: 'Matches', align: 'end' }
	]}
	rows={[{ key: 'sep', cells: ['Sep 2026', '3'] }]}
	{how}
	{unlock}
	{note}
>
	<div data-testid="made-up-chart">A made-up chart</div>
</ChartGroup>
