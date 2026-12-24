<script lang="ts">
	import { resolve } from '$app/paths';
	import { ROUTES } from '#lib/domain/index.js';
	import { SectionLink } from '#lib/ui/section/index.js';
	import { Segmented } from '#lib/ui/segmented/index.js';
	import RecapBody from './recap-body.svelte';
	import type { SeasonRecapView } from './season-recap-view.svelte.js';
	import {
		recapRatings,
		recapRatingsTitle,
		recapTiles,
		recapTitle,
		recapUnlock
	} from './season-recap.js';
	import type { Sharer } from './types.js';

	/** The season recap page's body (frontend#807): the year switcher, then the year's recap. */
	let {
		view,
		years,
		year,
		onyear,
		monthsHref,
		sharer
	}: {
		/** The parent owns it and loads it, for `year`. */
		view: SeasonRecapView;
		/** The years to pick from: the one under way, then the one before it. */
		years: readonly [number, number];
		year: number;
		/** The player picked another year. */
		onyear: (year: number) => void;
		/** The way to the year's months (frontend#915), beside the title of a ready recap. */
		monthsHref?: string;
		/** Given only when the player may share. */
		sharer?: Sharer;
	} = $props();

	const uid = $props.id();
	const thisYear = $derived(years[0]);
</script>

{#snippet months()}
	{#if monthsHref}<SectionLink href={monthsHref}>Month recaps</SectionLink>{/if}
{/snippet}

<div class="mt-8 grid justify-items-start">
	<Segmented
		name="{uid}-year"
		label="Year"
		hideLabel
		options={years.map((one) => ({ value: String(one), label: String(one) }))}
		bind:value={() => String(year), (value) => onyear(Number(value))}
	/>
</div>

<RecapBody
	{view}
	title={recapTitle(year, thisYear)}
	tiles={(recap) => recapTiles(recap, thisYear)}
	unlock={(recap) => ({
		...recapUnlock(recap, thisYear),
		action:
			year === thisYear ? { href: resolve(ROUTES.record), label: 'Record a match' } : undefined
	})}
	ratings={{ title: recapRatingsTitle(year), of: (recap) => recapRatings(recap, thisYear) }}
	aside={monthsHref ? months : undefined}
	{sharer}
/>
