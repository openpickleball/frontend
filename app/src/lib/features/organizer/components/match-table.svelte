<script lang="ts">
	import { Badge } from '#lib/ui/badge/index.js';
	import {
		Table,
		TableBody,
		TableCell,
		TableHead,
		TableHeader,
		TableRow
	} from '#lib/ui/table/index.js';
	import type { MatchTableGroup, MatchTableRow } from '../match-table.js';

	/**
	 * Matches, one a row, in groups. It has five columns where they fit. In a narrow box each row is
	 * a block with a small label before each value, so nothing is off the side of a phone. That
	 * `display` takes a table's roles away in some browsers, so each element says its own. A screen
	 * reader gets the column heads at every width, and not the small labels.
	 */
	let { label, groups }: { label: string; groups: readonly MatchTableGroup[] } = $props();

	const COLUMNS = ['Winners', 'Losers', 'Date', 'Score', 'Status'] as const;
	const CELL = 'block px-0 py-1 whitespace-normal @xl:table-cell @xl:px-2 @xl:py-2';

	const linkName = (row: MatchTableRow) =>
		`${row.first} ${row.decided ? 'beat' : 'against'} ${row.second}, ${row.date}`;
</script>

{#snippet names(row: MatchTableRow)}
	{#if row.href}
		<!-- eslint-disable svelte/no-navigation-without-resolve -- the row holds a whole address -->
		<a
			class="text-secondary underline underline-offset-4 hover:text-muted"
			href={row.href}
			aria-label={linkName(row)}
		>
			{row.first}
		</a>
	{:else}
		{row.first}
	{/if}
{/snippet}

{#snippet cell(column: (typeof COLUMNS)[number], row: MatchTableRow)}
	<TableCell role="cell" class={CELL}>
		<div class="flex flex-wrap gap-x-2 @xl:block">
			<span class="w-20 text-muted @xl:hidden" aria-hidden="true">{column}</span>
			<div class="min-w-0 flex-1 basis-40 wrap-anywhere">
				{#if column === 'Winners'}
					{@render names(row)}
				{:else if column === 'Losers'}
					{row.second}
				{:else if column === 'Date'}
					<span class="whitespace-nowrap">{row.date}</span>
				{:else if column === 'Score'}
					<!-- A line may end between two games, never inside one. -->
					{#each row.scores.split(' ') as game, index (index)}
						{index > 0 ? ' ' : ''}<span class="whitespace-nowrap">{game}</span>
					{/each}
				{:else}
					<Badge variant={row.badge.variant}>{row.badge.label}</Badge>
				{/if}
			</div>
		</div>
	</TableCell>
{/snippet}

<div class="@container">
	<Table role="table" aria-label={label} class="block @xl:table">
		<TableHeader role="rowgroup" class="sr-only @xl:not-sr-only @xl:table-header-group">
			<TableRow role="row">
				{#each COLUMNS as column (column)}
					<TableHead role="columnheader" scope="col">{column}</TableHead>
				{/each}
			</TableRow>
		</TableHeader>
		<!-- By index: a file can have a label that reads like the heading of the rows without one. -->
		{#each groups as group, index (index)}
			<TableBody role="rowgroup" class="block @xl:table-row-group">
				{#if group.label !== null}
					<TableRow role="row" class="block @xl:table-row">
						<TableHead
							role="rowheader"
							scope="rowgroup"
							colspan={COLUMNS.length}
							class="block h-auto px-0 pt-8 pb-2 wrap-anywhere whitespace-normal @xl:table-cell @xl:px-2"
						>
							{group.label}
						</TableHead>
					</TableRow>
				{/if}
				{#each group.rows as row (row.key)}
					{@const noted = row.notes.length > 0}
					<TableRow role="row" class={['block py-2 @xl:table-row', noted && 'border-b-0 pb-0']}>
						{#if row.decided}
							{@render cell('Winners', row)}
							{@render cell('Losers', row)}
						{:else}
							<TableCell role="cell" colspan={2} class={[CELL, 'wrap-anywhere']}>
								No winner: {@render names(row)} against {row.second}
							</TableCell>
						{/if}
						{@render cell('Date', row)}
						{@render cell('Score', row)}
						{@render cell('Status', row)}
					</TableRow>
					{#if noted}
						<TableRow role="row" class="block pb-2 @xl:table-row">
							<TableCell role="cell" colspan={COLUMNS.length} class={CELL}>
								{#each row.notes as note, index (index)}
									<p class="max-w-md">{note}</p>
								{/each}
							</TableCell>
						</TableRow>
					{/if}
				{/each}
			</TableBody>
		{/each}
	</Table>
</div>
