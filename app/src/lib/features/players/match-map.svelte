<script lang="ts">
	import ChevronRightIcon from '@lucide/svelte/icons/chevron-right';
	import { tick, untrack } from 'svelte';
	import { resolve } from '$app/paths';
	import {
		CHART_TONES,
		ChartFrame,
		ChartGuide,
		ChartKey,
		ChartLine,
		ChartLink,
		ChartPoint,
		ChartPointer,
		ChartSection,
		ChartTooltip,
		ChartValueAxis,
		ChartXLabels,
		RovingFocus,
		scaleLinear,
		valueAxis
	} from '#lib/ui/chart/index.js';
	import { DemonstrationBadge } from '#lib/ui/demonstration-badge/index.js';
	import { Item } from '#lib/ui/item/index.js';
	import { LoadingState } from '#lib/ui/loading-state/index.js';
	import { Section } from '#lib/ui/section/index.js';
	import { RESULTS } from './how-you-play-more.js';
	import {
		MAP_TITLE,
		MARKS,
		mapCaption,
		mapColumns,
		mapFigureCaption,
		mapKey,
		mapLeftOut,
		mapLine,
		mapNote,
		mapRows,
		mapState,
		mapSummary,
		mapTimes,
		mapUnlock,
		markName,
		marksAt,
		otherRating,
		playedAt,
		spotTitle
	} from './match-map.js';
	import type { MatchMapView } from './match-map-view.svelte.js';
	import type { RatingHistorySeries } from './rating-history-series.svelte.js';
	import { FORMAT_LABELS, formatPlayedOn, formatRating, formatRecordedAt } from './ratings.js';
	import StatsAlert from './stats-alert.svelte';
	import type { MatchMap, MatchResult } from './types.js';

	/**
	 * "Match map" on your own Insights page (frontend#920): a mark per match, by the date played and
	 * the other team's rating, with your own rating as a line from the history the page already has.
	 * Each mark links to its match. A press where marks overlap lists the matches there instead. On a
	 * 404 the section is left out, with no word about why.
	 */
	let {
		view,
		series
	}: {
		/** The parent owns it and loads it. */
		view: MatchMapView;
		/** Your rating history, for the line. Without it, the marks still show. */
		series: RatingHistorySeries;
	} = $props();

	const uid = $props.id();

	// Keeps the ring around the first and the last mark off the axis labels and inside the chart.
	const INSET = 10;
	let width = $state(0);
	// The labels are in rem and the drawing in pixels, so it needs the size of the player's text.
	let rem = $state(16);
	// Grows with the text, so the tooltip fits in half of it, clear of the mark it is about.
	const height = $derived(rem * 16.5);
	// Two dates side by side need about 11rem. With less, the last one goes on a line of its own.
	const stacked = $derived(width < rem * 11);
	// Room for "3.50" at the left and the dates under the plot, clear of the lowest mark.
	const pad = $derived({
		top: 16,
		right: 0,
		bottom: rem + 16 + (stacked ? rem : 0),
		left: rem * 2 + 8
	});

	const matches = $derived(view.answer?.matches ?? []);
	const line = $derived(view.answer ? mapLine(series.items, view.answer) : []);
	const hasLine = $derived(line.length > 0);
	const times = $derived(mapTimes(matches, line));
	const axis = $derived(
		valueAxis([
			...matches.map((match) => match.opponentRating),
			...line.flatMap((run) => run.map((point) => point.value))
		])
	);
	const xOf = $derived(
		scaleLinear(times, [pad.left + INSET, Math.max(pad.left + INSET, width - INSET)])
	);
	const yOf = $derived(scaleLinear([axis.min, axis.max], [height - pad.bottom, pad.top]));
	const marks = $derived(
		matches.map((match) => ({ match, x: xOf(playedAt(match)), y: yOf(match.opponentRating) }))
	);
	// Many marks in a narrow chart are drawn smaller, so the line still shows between them.
	const small = $derived((width - pad.left) / marks.length < 2.5);
	const runs = $derived(
		line.map((run) => run.map(({ time, value }) => ({ x: xOf(time), y: yOf(value) })))
	);

	// Focus wins over the pointer, as in the rating history chart.
	const roving = new RovingFocus();
	const pointer = new ChartPointer(() => marks);
	const active = $derived(roving.focused ?? pointer.hovered);
	const tip = $derived(active === null ? null : (marks[active] ?? null));
	const pointed = $derived(pointer.hovered === null ? null : (marks[pointer.hovered] ?? null));
	const stops = $derived(marks.map((_, index) => index));
	const stop = $derived(roving.stop(stops));

	/** The codes of the matches at the spot last pressed, when marks overlap there. */
	let spot = $state.raw<readonly string[]>([]);
	const spotMatches = $derived(matches.filter((match) => spot.includes(match.code)).toReversed());
	let spotList = $state<HTMLElement | null>(null);

	// Other matches: a mark or a list kept from the last ones never shows.
	$effect.pre(() => {
		void matches;
		untrack(() => {
			roving.reset();
			pointer.hovered = null;
			spot = [];
		});
	});

	const href = (code: string) => resolve('/matches/[code]', { code });

	/** A plain press lists the matches where marks overlap. Any other click stays the browser's. */
	async function press(event: MouseEvent) {
		if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
		if (pointer.hovered === null) return;
		const there = marksAt(marks, pointer.hovered);
		if (there.length < 2) return;
		event.preventDefault();
		spot = there.map((index) => marks[index].match.code);
		await tick();
		// The list can start below the window or behind the tab bar.
		spotList?.firstElementChild?.scrollIntoView({ block: 'nearest' });
	}

	let root = $state<HTMLElement | null>(null);

	// Try again is gone while it loads again, so put focus on the section once it settles. A 404
	// then leaves the section out, so focus goes to the page title. A dropped retry (the page moved
	// on) moves no focus.
	async function retry() {
		if (!(await view.retry())) return;
		await tick();
		(root?.isConnected ? root : document.querySelector<HTMLElement>('h1[tabindex]'))?.focus();
	}
</script>

<!-- A result's mark, or the line, outside the chart. -->
{#snippet sample(result: MatchResult | null)}
	<svg width="16" height="16" class="shrink-0 overflow-visible" aria-hidden="true">
		{#if result}
			<ChartPoint x={8} y={8} {...MARKS[result]} />
		{:else}
			<line x1="0" x2="16" y1="8" y2="8" class={CHART_TONES.neutral.stroke} stroke-width="2" />
		{/if}
	</svg>
{/snippet}

{#snippet leftOut(map: MatchMap)}
	{const text = $derived(mapLeftOut(map))}
	{#if text}
		<p class="max-w-md text-sm text-muted" data-testid="map-left-out">{text}</p>
	{/if}
{/snippet}

{#snippet chart(map: MatchMap)}
	{const [from, to] = $derived(times.map((time) => formatRecordedAt(new Date(time).toISOString())))}
	<div class="relative grid min-w-0 gap-4">
		<!-- One rem wide, to read the text size from. -->
		<span class="invisible absolute w-4" aria-hidden="true" bind:clientWidth={rem}></span>
		<div class="min-w-0">
			<ChartFrame
				caption={mapFigureCaption(map, hasLine)}
				{height}
				{pad}
				label="Your {FORMAT_LABELS[map.format]} matches by date"
				{pointer}
				bind:width
				data-testid="map-chart"
			>
				{#snippet children(plot)}
					<g aria-hidden="true">
						<ChartValueAxis {plot} ticks={axis.ticks} y={yOf} format={formatRating} />
						{#if from === to}
							<ChartXLabels {plot} labels={[{ x: (plot.left + plot.right) / 2, text: from }]} />
						{:else}
							<ChartXLabels
								plot={{ ...plot, height: plot.height - (stacked ? rem : 0) }}
								labels={[{ x: plot.left, text: from, anchor: 'start' }]}
							/>
							<ChartXLabels {plot} labels={[{ x: plot.right, text: to, anchor: 'end' }]} />
						{/if}
						{#if tip}<ChartGuide {plot} x={tip.x} />{/if}
						<g data-testid="map-line"><ChartLine {runs} /></g>
					</g>
					{#each marks as mark, index (mark.match.code)}
						<ChartLink
							bind:element={roving.elements[index]}
							href={href(mark.match.code)}
							aria-label={markName(mark.match, map.format)}
							tabindex={index === stop ? 0 : -1}
							class="pointer-events-none outline-none"
							data-testid="map-mark"
							onfocus={() => roving.enter(index)}
							onblur={() => roving.leave()}
							onkeydown={(event) => roving.keydown(event, stops, index)}
						>
							<ChartPoint x={mark.x} y={mark.y} {...MARKS[mark.match.result]} {small} />
						</ChartLink>
					{/each}
					{#if tip}
						<!-- The active mark again, over the ones that cover it. -->
						<g aria-hidden="true" class="pointer-events-none">
							<ChartPoint x={tip.x} y={tip.y} {...MARKS[tip.match.result]} {small} active />
						</g>
					{/if}
					{#if pointed}
						<!-- The pointer's link: one real link over the plot to the match the pointer is nearest, as
						     in the rating history chart. A mouse down takes no focus, so focus never sits on a link
						     hidden from screen readers. The click opens it, or lists the matches at that spot. -->
						<ChartLink
							href={href(pointed.match.code)}
							tabindex={-1}
							aria-hidden="true"
							data-testid="map-pointer-link"
							onmousedown={(event) => event.preventDefault()}
							onclick={press}
						>
							<rect x="0" y="0" width={plot.width} height={plot.height} class="fill-transparent" />
						</ChartLink>
					{/if}
				{/snippet}
				{#snippet tooltip()}
					{#if tip}
						<ChartTooltip x={tip.x} y={tip.y} {width} {height}>
							<span class="flex flex-wrap gap-x-2 tabular-nums">
								<span class="font-semibold text-secondary">
									{formatRating(tip.match.opponentRating)}
								</span>
								<span class="text-muted">{otherRating(map.format)}</span>
							</span>
							<span class="text-secondary">{RESULTS[tip.match.result].word}</span>
							<span class="text-muted">{formatPlayedOn(tip.match.playedOn)}</span>
						</ChartTooltip>
					{/if}
				{/snippet}
			</ChartFrame>
			<!-- Always there, so a screen reader hears the list appear. The title is new with each press, so
			     it hears the list at another spot with as many matches too. -->
			<div role="status">
				{#key spot}
					{#if spotMatches.length > 0}
						<p id="{uid}-spot" class="mt-4 font-semibold text-secondary">
							{spotTitle(spotMatches.length)}
						</p>
					{/if}
				{/key}
			</div>
			{#if spotMatches.length > 0}
				<ul
					bind:this={spotList}
					class="divide-y divide-line"
					aria-labelledby="{uid}-spot"
					data-testid="map-spot"
				>
					{#each spotMatches as match (match.code)}
						<li>
							<Item class="min-h-11 gap-3 py-2 text-sm">
								{#snippet child({ props })}
									<a href={resolve('/matches/[code]', { code: match.code })} {...props}>
										{@render sample(match.result)}
										<span class="min-w-0 flex-1 tabular-nums">{markName(match, map.format)}</span>
										<ChevronRightIcon class="size-4 shrink-0 text-muted" aria-hidden="true" />
									</a>
								{/snippet}
							</Item>
						</li>
					{/each}
				</ul>
			{/if}
		</div>
		{#if width > 0}
			<ChartKey entries={mapKey(matches, hasLine)}>
				{#snippet mark(entry)}{@render sample(entry.result)}{/snippet}
			</ChartKey>
		{/if}
		<p class="max-w-md text-sm text-muted" data-testid="map-note">{mapNote(map, hasLine)}</p>
		{@render leftOut(map)}
	</div>
{/snippet}

{#if view.answer}
	{const map = $derived(view.answer)}
	{const state = $derived(mapState(map))}
	<!-- ChartSection shows its children only when sparse or full, and an empty map can still have
	     matches left out to count. -->
	<ChartSection
		bind:ref={root}
		title={MAP_TITLE}
		tabindex={-1}
		class="outline-none"
		state={state === 'empty' ? 'sparse' : state}
		summary={state === 'full' ? mapSummary(map) : ''}
		caption={mapCaption(map.format)}
		columns={mapColumns(map.format)}
		rows={mapRows(matches)}
		unlock={mapUnlock(map)}
	>
		{#snippet tag()}
			{#if map.demonstration && state === 'full'}<DemonstrationBadge yours />{/if}
		{/snippet}
		{#if state === 'full'}{@render chart(map)}{:else}{@render leftOut(map)}{/if}
	</ChartSection>
{:else if view.status === 'loading' || view.status === 'error'}
	<Section bind:ref={root} title={MAP_TITLE} tabindex={-1} class="outline-none">
		{#if view.status === 'error'}
			<StatsAlert
				kind={view.errorKind}
				failed="Your match map didn't load."
				offline="Your match map needs a connection."
				onretry={retry}
			/>
		{:else}
			<LoadingState label="Loading your match map…" />
		{/if}
	</Section>
{/if}
