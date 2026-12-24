<script lang="ts">
	import { tick } from 'svelte';
	import { resolve } from '$app/paths';
	import { ROUTES } from '#lib/domain/index.js';
	import { CHART_CLASSES, ChartFrame, ChartKey, ChartSection } from '#lib/ui/chart/index.js';
	import { LoadingState } from '#lib/ui/loading-state/index.js';
	import { Section } from '#lib/ui/section/index.js';
	import ActivityMark from './activity-mark.svelte';
	import type { ActivityView } from './activity-view.svelte.js';
	import {
		ACTIVITY_CAPTION,
		ACTIVITY_COLUMNS,
		ACTIVITY_EMPTY,
		ACTIVITY_SPARSE_UNLOCK,
		ACTIVITY_TITLE,
		activityCells,
		activityNote,
		activityRows,
		activitySummary,
		activityWindow,
		monthLabels,
		placeMonths,
		sparseText,
		type ActivityLevel
	} from './activity.js';
	import StatsAlert from './stats-alert.svelte';
	import type { Activity } from './types.js';

	/**
	 * "When you play" on your own Insights page (frontend#790): the days you played in the last
	 * year, as a calendar with a row per weekday and a column per week. The summary and the table
	 * hold the whole year at every width. A narrow screen draws fewer months of it and says so.
	 */
	let { view }: { /** The parent owns it and loads it. */ view: ActivityView } = $props();

	const KEY: readonly { label: string; level: ActivityLevel }[] = [
		{ label: '1 match', level: 'one' },
		{ label: '2 or 3 matches', level: 'few' },
		{ label: '4 or more matches', level: 'many' }
	];
	const DAY_LABELS = [
		{ text: 'Mon', row: 0 },
		{ text: 'Wed', row: 2 },
		{ text: 'Fri', row: 4 }
	];
	// A week is never wider than this, so three months on a wide phone don't draw huge squares.
	const MAX_WEEK = 20;
	const MARK_GAP = 2;

	let width = $state(0);
	// The labels are in rem and the drawing in pixels, so it needs the size of the player's text.
	let rem = $state(16);

	// Room for the labels, which grow with the text.
	const left = $derived(rem * 2.25);
	const top = $derived(rem * 1.75);
	const room = $derived(Math.max(0, width - left));

	/** Where everything goes, for the width there is. */
	function layout(activity: Activity) {
		const window = activityWindow(activity, room);
		const pitch = Math.min(MAX_WEEK, room / window.weeks);
		// At least half a line of text, so the labels, two rows apart, never touch.
		const rowPitch = Math.max(pitch, rem * 0.6);
		return {
			window,
			pitch,
			rowPitch,
			size: Math.max(1, pitch - MARK_GAP),
			height: top + rowPitch * 7,
			months: placeMonths(monthLabels(window), {
				pitch,
				name: rem * 1.75,
				gap: rem * 0.5,
				width: room
			})
		};
	}

	let root = $state<HTMLElement | null>(null);

	// Try again is gone while the days load again, so put focus on the section once they settle,
	// not let it fall to the page body. A dropped retry (the page moved on) moves no focus.
	async function retry() {
		if (!(await view.retry())) return;
		await tick();
		root?.focus();
	}
</script>

{#snippet calendar(activity: Activity, caption: string)}
	{const drawn = $derived(layout(activity))}
	<div class="relative grid min-w-0 gap-4">
		<!-- One rem wide, to read the text size from. -->
		<span class="invisible absolute w-4" aria-hidden="true" bind:clientWidth={rem}></span>
		<ChartFrame
			{caption}
			height={drawn.height}
			pad={{ top, right: 0, bottom: 0, left }}
			bind:width
			data-testid="activity-calendar"
		>
			{#snippet children(plot)}
				{#each drawn.months as month (month.x)}
					<text
						x={plot.left + month.x}
						y={plot.top - rem * 0.75}
						class={[CHART_CLASSES.label, 'text-xs']}
					>
						{month.text}
					</text>
				{/each}
				{#each DAY_LABELS as label (label.row)}
					<text
						x="0"
						y={plot.top + (label.row + 0.5) * drawn.rowPitch}
						dominant-baseline="central"
						class={[CHART_CLASSES.label, 'text-xs']}
					>
						{label.text}
					</text>
				{/each}
				{#each activityCells(activity, drawn.window) as cell (cell.date)}
					<g data-testid="activity-day" data-date={cell.date} data-level={cell.level}>
						<ActivityMark
							level={cell.level}
							x={plot.left + cell.column * drawn.pitch + (drawn.pitch - drawn.size) / 2}
							y={plot.top + cell.row * drawn.rowPitch + (drawn.rowPitch - drawn.size) / 2}
							size={drawn.size}
						/>
					</g>
				{/each}
			{/snippet}
		</ChartFrame>
		<ChartKey entries={KEY}>
			{#snippet mark(entry)}
				<svg viewBox="0 0 12 12" class="size-3 shrink-0">
					<ActivityMark level={entry.level} x={0} y={0} size={12} />
				</svg>
			{/snippet}
		</ChartKey>
		<p class="max-w-md text-sm text-muted" data-testid="activity-note">
			{activityNote(activity, drawn.window)}
		</p>
	</div>
{/snippet}

{#if view.status === 'ready' && view.activity}
	{const activity = $derived(view.activity)}
	{const only = $derived(activity.days.length === 1 ? sparseText(activity.days[0]) : null)}
	{const summary = $derived(activitySummary(activity))}
	<ChartSection
		bind:ref={root}
		title={ACTIVITY_TITLE}
		tabindex={-1}
		class="outline-none"
		state={activity.days.length === 0 ? 'empty' : only ? 'sparse' : 'full'}
		{summary}
		caption={ACTIVITY_CAPTION}
		columns={ACTIVITY_COLUMNS}
		rows={activityRows(activity)}
		unlock={only
			? { text: only, unlock: ACTIVITY_SPARSE_UNLOCK }
			: { ...ACTIVITY_EMPTY, action: { href: resolve(ROUTES.record), label: 'Record a match' } }}
	>
		{@render calendar(activity, only ?? summary)}
	</ChartSection>
{:else if view.status !== 'idle'}
	<Section bind:ref={root} title={ACTIVITY_TITLE} tabindex={-1} class="outline-none">
		{#if view.status === 'error'}
			<StatsAlert
				kind={view.errorKind}
				failed="The days you played didn't load."
				offline="The days you played need a connection."
				onretry={retry}
			/>
		{:else}
			<LoadingState label="Loading the days you played…" />
		{/if}
	</Section>
{/if}
