<script lang="ts">
	import { resolve } from '$app/paths';
	import { ROUTES } from '#lib/domain/index.js';
	import { NativeSelect, NativeSelectOption } from '#lib/ui/native-select/index.js';
	import {
		monthName,
		monthRatings,
		monthRatingsTitle,
		monthTiles,
		monthTitle,
		monthUnlock
	} from './month-recap.js';
	import RecapBody from './recap-body.svelte';
	import type { MonthRecapView } from './recap-view.svelte.js';
	import type { Sharer } from './types.js';

	/**
	 * The month recap page's body (frontend#915): the month picker, then the month's recap. A select,
	 * because there are more than three months to pick from.
	 */
	let {
		view,
		months,
		month,
		onmonth,
		sharer
	}: {
		/** The parent owns it and loads it, for `month`. */
		view: MonthRecapView;
		/** The months to pick from, such as `2026-09`: the one under way first. */
		months: readonly string[];
		month: string;
		/** The player picked another month. */
		onmonth: (month: string) => void;
		/** Given only when the player may share. */
		sharer?: Sharer;
	} = $props();

	const uid = $props.id();
	const thisMonth = $derived(months[0]);
</script>

<div class="mt-8 grid max-w-md gap-2">
	<label for="{uid}-month" class="text-base font-semibold text-secondary">Month</label>
	<NativeSelect id="{uid}-month" bind:value={() => month, (value) => onmonth(String(value))}>
		{#each months as one (one)}
			<NativeSelectOption value={one}>{monthName(one)}</NativeSelectOption>
		{/each}
	</NativeSelect>
</div>

<RecapBody
	{view}
	title={monthTitle(month, thisMonth)}
	tiles={(recap) => monthTiles(recap, thisMonth)}
	unlock={(recap) => ({
		...monthUnlock(recap, thisMonth),
		action:
			month === thisMonth ? { href: resolve(ROUTES.record), label: 'Record a match' } : undefined
	})}
	ratings={{ title: monthRatingsTitle(month), of: (recap) => monthRatings(recap, thisMonth) }}
	{sharer}
/>
