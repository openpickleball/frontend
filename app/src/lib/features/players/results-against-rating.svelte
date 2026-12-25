<script lang="ts">
	import { tick, untrack } from 'svelte';
	import { resolve } from '$app/paths';
	import {
		CHART_CLASSES,
		ChartFrame,
		ChartGuide,
		ChartLink,
		ChartNumbers,
		ChartPoint,
		ChartPointer,
		ChartSection,
		ChartTooltip,
		ChartValueAxis,
		ChartXLabels,
		RovingFocus,
		scaleLinear
	} from '#lib/ui/chart/index.js';
	import { DemonstrationBadge } from '#lib/ui/demonstration-badge/index.js';
	import { LoadingState } from '#lib/ui/loading-state/index.js';
	import { Section } from '#lib/ui/section/index.js';
	import { percent } from './how-you-play.js';
	import {
		RESULTS_COLUMNS,
		RESULTS_TITLE,
		axisLabel,
		differenceText,
		latestMatches,
		resultName,
		resultsAxis,
		resultsCaption,
		resultsFigureCaption,
		resultsNote,
		resultsRows,
		resultsState,
		resultsSummary,
		resultsUnlock,
		sharesText
	} from './performance.js';
	import type { PerformanceView } from './performance-view.svelte.js';
	import { FORMAT_LABELS, formatPlayedOn } from './ratings.js';
	import StatsAlert from './stats-alert.svelte';
	import type { Performance } from './types.js';

	/**
	 * "Results against your rating" on your own Insights page (frontend#798): a dot per match, above
	 * or below a line at what the ratings predicted, and the average as sent. The matches are evenly
	 * spaced, in the order sent, because a day can hold several. Each dot links to its match. On a
	 * 404 the section is left out, with no word about why.
	 */
	let { view }: { /** The parent owns it and loads it. */ view: PerformanceView } = $props();

	// Keeps the ring around the first and the last dot off the axis labels and inside the chart.
	const INSET = 10;
	let width = $state(0);
	// The labels are in rem and the drawing in pixels, so it needs the size of the player's text.
	let rem = $state(16);
	// Grows with the text, so the tooltip fits in it.
	const height = $derived(Math.max(192, rem * 8));

	const matches = $derived(view.answer ? latestMatches(view.answer) : []);
	const axis = $derived(resultsAxis(matches));
	// Room for "+100" at the left and a line of text under the plot, clear of the lowest dot.
	const pad = $derived({ top: 16, right: 0, bottom: rem * 0.75 + 20, left: rem * 2 + 8 });
	const xOf = $derived(
		scaleLinear(
			[0, matches.length - 1],
			[pad.left + INSET, Math.max(pad.left + INSET, width - INSET)]
		)
	);
	const yOf = $derived(scaleLinear([axis.min, axis.max], [height - pad.bottom, pad.top]));
	const dots = $derived(
		matches.map((match, index) => ({ match, x: xOf(index), y: yOf(percent(match.difference)) }))
	);

	// Focus wins over the pointer, as in the rating history chart.
	const roving = new RovingFocus();
	const pointer = new ChartPointer(() => dots.map((dot) => dot.x));
	const active = $derived(roving.focused ?? pointer.hovered);
	const tip = $derived(active === null ? null : (dots[active] ?? null));
	const pointed = $derived(pointer.hovered === null ? null : (dots[pointer.hovered] ?? null));
	const stops = $derived(dots.map((_, index) => index));
	const stop = $derived(roving.stop(stops));

	// Other matches: a dot kept from the last ones never shows.
	$effect.pre(() => {
		void matches;
		untrack(() => {
			roving.reset();
			pointer.hovered = null;
		});
	});

	const href = (code: string) => resolve('/matches/[code]', { code });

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

{#snippet chart(performance: Performance)}
	{const label = $derived(FORMAT_LABELS[performance.format])}
	<div class="relative grid min-w-0 gap-4">
		<!-- One rem wide, to read the text size from. -->
		<span class="invisible absolute w-4" aria-hidden="true" bind:clientWidth={rem}></span>
		<ChartFrame
			caption={resultsFigureCaption(dots.length, performance.format)}
			{height}
			{pad}
			label="Your {label} matches"
			{pointer}
			bind:width
			data-testid="results-chart"
		>
			{#snippet children(plot)}
				<g aria-hidden="true">
					<ChartValueAxis {plot} ticks={axis.ticks} y={yOf} format={axisLabel} />
					<!-- What the ratings predicted: stronger than the grid. -->
					<line
						x1={plot.left}
						x2={plot.right}
						y1={yOf(0)}
						y2={yOf(0)}
						class={CHART_CLASSES.guide}
						stroke-width="1"
						data-testid="results-zero"
					/>
					{#if dots.length > 1}
						<ChartXLabels
							{plot}
							labels={[
								{ x: plot.left, text: 'Oldest', anchor: 'start' },
								{ x: plot.right, text: 'Newest', anchor: 'end' }
							]}
						/>
					{/if}
					{#if tip}<ChartGuide {plot} x={tip.x} />{/if}
				</g>
				{#each dots as dot, index (dot.match.code)}
					<ChartLink
						bind:element={roving.elements[index]}
						href={href(dot.match.code)}
						aria-label={resultName(dot.match)}
						tabindex={index === stop ? 0 : -1}
						class="pointer-events-none outline-none"
						data-testid="results-dot"
						onfocus={() => roving.enter(index)}
						onblur={() => roving.leave()}
						onkeydown={(event) => roving.keydown(event, stops, index)}
					>
						<ChartPoint x={dot.x} y={dot.y} active={active === index} />
					</ChartLink>
				{/each}
				{#if pointed}
					<!-- The pointer's link: one real link over the plot to the match the pointer is nearest, as
					     in the rating history chart. A mouse down takes no focus, so focus never sits on a link
					     hidden from screen readers. The click still opens it. -->
					<ChartLink
						href={href(pointed.match.code)}
						tabindex={-1}
						aria-hidden="true"
						data-testid="results-pointer-link"
						onmousedown={(event) => event.preventDefault()}
					>
						<rect x="0" y="0" width={plot.width} height={plot.height} class="fill-transparent" />
					</ChartLink>
				{/if}
			{/snippet}
			{#snippet tooltip()}
				{#if tip}
					<ChartTooltip x={tip.x} {width}>
						<span class="flex flex-wrap gap-x-2 tabular-nums">
							<span class="font-semibold text-secondary">
								{differenceText(tip.match.difference)}
							</span>
							<span class="text-muted">in every 100</span>
						</span>
						<span class="text-muted tabular-nums">{sharesText(tip.match)}</span>
						<span class="text-muted">{formatPlayedOn(tip.match.playedOn)}</span>
					</ChartTooltip>
				{/if}
			{/snippet}
		</ChartFrame>
		<p class="max-w-md text-sm text-muted" data-testid="results-note">
			{resultsNote(performance)}
		</p>
	</div>
{/snippet}

{#if view.answer}
	{const performance = $derived(view.answer)}
	{const state = $derived(resultsState(performance))}
	{const numbers = $derived({
		caption: resultsCaption(performance.format),
		columns: RESULTS_COLUMNS,
		rows: resultsRows(matches)
	})}
	<ChartSection
		bind:ref={root}
		title={RESULTS_TITLE}
		tabindex={-1}
		class="outline-none"
		{state}
		summary={resultsSummary(performance)}
		{...numbers}
		unlock={resultsUnlock(performance)}
	>
		{#snippet tag()}
			{#if performance.demonstration && state !== 'empty'}<DemonstrationBadge yours />{/if}
		{/snippet}
		{@render chart(performance)}
		<!-- ChartSection has the table only when full. -->
		{#if state === 'sparse'}<ChartNumbers {...numbers} />{/if}
	</ChartSection>
{:else if view.status === 'loading' || view.status === 'error'}
	<Section bind:ref={root} title={RESULTS_TITLE} tabindex={-1} class="outline-none">
		{#if view.status === 'error'}
			<StatsAlert
				kind={view.errorKind}
				failed="Your results against your rating didn't load."
				offline="Your results against your rating need a connection."
				onretry={retry}
			/>
		{:else}
			<LoadingState label="Loading your results against your rating…" />
		{/if}
	</Section>
{/if}
