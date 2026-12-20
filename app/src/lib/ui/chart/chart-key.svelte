<script lang="ts" module>
	/** One entry in a chart's key: a swatch (a background class) and its word. */
	export type ChartKeyEntry = { readonly label: string; readonly swatch: string };
</script>

<script lang="ts">
	/**
	 * What a chart's colors mean, under it. Hidden from screen readers: the colors add nothing they
	 * don't already get from the marks' names, the caption or a table.
	 */
	let { entries }: { entries: readonly ChartKeyEntry[] } = $props();
</script>

<ul aria-hidden="true" class="flex flex-wrap gap-x-4 gap-y-1" data-testid="chart-key">
	{#each entries as entry (entry.label)}
		<li class="flex items-center gap-2 text-sm text-muted">
			<span class={['size-2.5 shrink-0 rounded-full', entry.swatch]}></span>
			{entry.label}
		</li>
	{/each}
</ul>
