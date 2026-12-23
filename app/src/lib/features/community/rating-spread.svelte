<script lang="ts">
	import { onMount, tick, untrack } from 'svelte';
	import { session } from '#lib/features/auth/index.js';
	import { StatsAlert, fetchRatings } from '#lib/features/players/index.js';
	import { ChartNumbers, ChartSummary, ChartUnlock } from '#lib/ui/chart/index.js';
	import { DemonstrationBadge } from '#lib/ui/demonstration-badge/index.js';
	import { LoadingState } from '#lib/ui/loading-state/index.js';
	import { Section } from '#lib/ui/section/index.js';
	import {
		SPREAD_HOW_TO_READ,
		SPREAD_TITLE,
		placeHelp,
		placeOf,
		placeText,
		spreadNote,
		spreadSummary,
		spreadTable,
		spreadUnlock
	} from './rating-spread.js';
	import { fetchRatingSpreads } from './services.js';
	import SpreadChart from './spread-chart.svelte';
	import { StatRead } from './stat-read.svelte.js';
	import type { OwnRatings, RatingSpread } from './types.js';

	/**
	 * "How ratings are spread" on the Community page (frontend#792): how many players have a rating
	 * in each range, for the picked format, and where the player's own rating is. The charts and the
	 * player's ratings are two reads. The section waits for both, so nothing moves when the second
	 * one arrives, and a failure of the ratings only leaves the marker out. Both answers hold both
	 * formats, so a pick reads nothing.
	 */
	let {
		format,
		readCode,
		fetch = fetchRatingSpreads,
		readRatings = fetchRatings
	}: {
		format: RatingSpread['format'];
		/** The player's own code, null for an account with no player. It throws when it can't be read. */
		readCode: () => Promise<string | null>;
		/** Seams for tests. */
		fetch?: () => Promise<RatingSpread[]>;
		readRatings?: (code: string) => Promise<OwnRatings>;
	} = $props();

	const charts = new StatRead(untrack(() => fetch));
	const own = new StatRead(async () => {
		const account = session.email;
		const code = await readCode();
		// Nothing about the player is read once they are leaving.
		if (session.signOutPending || session.deleting) throw new Error('The player is leaving.');
		return { account, ratings: code === null ? null : await readRatings(code) };
	});

	// Both reads have settled. It stays true while only the ratings load again, so the chart stays.
	let settled = $state(false);
	async function load(): Promise<boolean> {
		settled = false;
		const kept = await Promise.all([charts.load(), own.load()]);
		settled = kept[0];
		return settled;
	}
	onMount(() => {
		void load();
		return () => {
			charts.cancel();
			own.cancel();
		};
	});

	const spread = $derived(charts.value?.find((one) => one.format === format));
	// Null too when the ratings were read for an account that has left since.
	const place = $derived(
		spread && own.value && own.value.account === session.email
			? placeOf(spread, own.value.ratings)
			: null
	);
	const shown = $derived(settled && spread && !spread.sparse ? spread : null);

	let root = $state<HTMLElement | null>(null);

	// Try again is gone while a read runs again, so put focus on the section once it settles, not let
	// it fall to the page body. A dropped retry (the player left the page) moves no focus, and neither
	// does one that settles after the player went on to something else, such as the format picker.
	async function retry(read: () => Promise<boolean>) {
		if (!(await read())) return;
		await tick();
		if (document.activeElement === document.body) root?.focus();
	}
</script>

{#snippet tag()}
	{#if shown?.demonstration}<DemonstrationBadge />{/if}
{/snippet}

{#snippet yours(from: RatingSpread)}
	{@const text = placeText(from, place)}
	{@const help = placeHelp(from, place)}
	{#if text}
		<div class="grid max-w-md gap-2">
			<p>{text}</p>
			{#if help}<p class="text-muted">{help}</p>{/if}
		</div>
	{/if}
{/snippet}

<Section bind:ref={root} title={SPREAD_TITLE} tabindex={-1} class="outline-none" {tag}>
	{#if !settled}
		<LoadingState label="Loading how ratings are spread…" />
	{:else if charts.status === 'error'}
		<StatsAlert
			kind={charts.errorKind}
			failed="How ratings are spread didn't load."
			offline="How ratings are spread needs a connection."
			onretry={() => retry(load)}
		/>
	{:else if shown}
		<div class="grid min-w-0 gap-4">
			<ChartSummary text={spreadSummary(shown)} />
			{#if own.status === 'loading'}
				<LoadingState label="Loading your rating…" />
			{:else if own.status === 'error'}
				<StatsAlert
					kind={own.errorKind}
					failed="Your rating didn't load, so the chart can't show where you are."
					offline="Your rating needs a connection."
					onretry={() => retry(() => own.retry())}
				/>
			{:else}
				{@render yours(shown)}
			{/if}
			<SpreadChart spread={shown} value={place?.kind === 'here' ? place.value : null} />
			<p class="max-w-md">{SPREAD_HOW_TO_READ}</p>
			<ChartNumbers {...spreadTable(shown, place)} />
			<p class="max-w-md text-sm text-muted">{spreadNote(shown)}</p>
		</div>
	{:else}
		<div class="grid min-w-0 gap-4">
			<ChartUnlock {...spreadUnlock(spread)} />
			{#if spread}{@render yours(spread)}{/if}
		</div>
	{/if}
</Section>
