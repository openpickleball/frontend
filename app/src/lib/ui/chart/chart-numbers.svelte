<script lang="ts" module>
	/** One column of a chart's table. `end` lines numbers up at the right. */
	export type ChartColumn = { key: string; label: string; align?: 'start' | 'end' };
	/** One row: a key, then one string per column. The first is the row's header. */
	export type ChartRow = { key: string; cells: readonly string[] };
</script>

<script lang="ts">
	import ChevronDownIcon from '@lucide/svelte/icons/chevron-down';
	import {
		Table,
		TableBody,
		TableCaption,
		TableCell,
		TableHead,
		TableHeader,
		TableRow
	} from '#lib/ui/table/index.js';

	/**
	 * The table behind "See the numbers" under a chart (frontend#787): a native disclosure, closed
	 * at first, holding the same values the chart draws. It draws only the strings it is given.
	 */
	let {
		caption,
		columns,
		rows
	}: { caption: string; columns: readonly ChartColumn[]; rows: readonly ChartRow[] } = $props();

	const alignClass = (column: ChartColumn | undefined) =>
		column?.align === 'end' ? 'text-right' : 'text-left';
</script>

<!-- min-w-0: as a grid item it would otherwise keep the table's full width as its smallest size,
     so the page would scroll sideways instead of the table's own box. -->
<details class="group/numbers min-w-0" data-testid="chart-numbers">
	<summary
		class="flex min-h-11 w-fit cursor-pointer list-none items-center gap-2 font-semibold text-secondary [&::-webkit-details-marker]:hidden"
	>
		<ChevronDownIcon
			class="size-5 shrink-0 text-muted transition-transform group-open/numbers:rotate-180 motion-reduce:transition-none"
			aria-hidden="true"
		/>
		See the numbers
	</summary>
	<div class="mt-2">
		<Table class="caption-top" region={caption}>
			<TableCaption class="mt-0 mb-2 text-left">{caption}</TableCaption>
			<TableHeader>
				<TableRow>
					{#each columns as column (column.key)}
						<TableHead scope="col" class={alignClass(column)}>{column.label}</TableHead>
					{/each}
				</TableRow>
			</TableHeader>
			<TableBody>
				{#each rows as row (row.key)}
					<TableRow>
						{#each row.cells as cell, index (index)}
							{#if index === 0}
								<TableHead
									scope="row"
									class="h-auto py-2 align-top font-normal {alignClass(columns[0])}"
								>
									{cell}
								</TableHead>
							{:else}
								<TableCell class="tabular-nums {alignClass(columns[index])}">{cell}</TableCell>
							{/if}
						{/each}
					</TableRow>
				{/each}
			</TableBody>
		</Table>
	</div>
</details>
