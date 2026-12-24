<script lang="ts">
	import { tick, untrack } from 'svelte';
	import { resolve } from '$app/paths';
	import StatsAlert from './stats-alert.svelte';
	import { LoadingState } from '#lib/ui/loading-state/index.js';
	import { NativeSelect, NativeSelectOption } from '#lib/ui/native-select/index.js';
	import {
		ChartFrame,
		ChartGuide,
		ChartHowLink,
		ChartKey,
		ChartLine,
		ChartLink,
		ChartNumbers,
		ChartPoint,
		ChartPointer,
		ChartStrip,
		ChartSummary,
		ChartTooltip,
		ChartUnlock,
		ChartValueAxis,
		ChartXLabels,
		RovingFocus,
		STRIP_HEIGHT,
		scaleLinear,
		stripRuns,
		valueAxis,
		type ChartStripRun
	} from '#lib/ui/chart/index.js';
	import { HOW_RATINGS_WORK_URL } from '#lib/ui/legal.js';
	import { LEVEL_LABELS, LEVEL_STEPS, ReliabilityMeter } from '#lib/ui/reliability-meter/index.js';
	import {
		CHART_RANGES,
		inRange,
		offeredRanges,
		rangeEmptyText,
		rangeNothingText,
		shownRange,
		type ChartRange
	} from './chart-range.js';
	import {
		CHART_KEY,
		changeText,
		deltaClass,
		chartFormats,
		chartSeries,
		defaultChartFormat,
		historySummary,
		historyTable,
		levelSummary,
		mainFormatChanges,
		nothingCounted,
		pointTone
	} from './rating-history-chart.js';
	import type { RatingHistorySeries } from './rating-history-series.svelte.js';
	import { CHANGE_KINDS, FORMAT_LABELS, formatRating, formatRecordedAt } from './ratings.js';
	import type { RatingChange, RatingFormat } from './types.js';

	/**
	 * A player's rating history as a line, one format at a time. Only Singles and Doubles are
	 * charted. Our own SVG: see Decisions in plans/rating-history-chart/plan.md. It plots each change's
	 * value and shows its change as the backend sent them, and works no rating out. A strip under the
	 * plot (frontend#791) shows the reliability level the backend sent with each change. A summary
	 * sentence sits above the plot, and the table behind "See the numbers" under it is a disclosure,
	 * not a Chart or Table switch, built from the same changes (frontend#787).
	 */
	let {
		series,
		linkMatches,
		format: picked,
		range = $bindable('all'),
		onrange,
		now = () => new Date()
	}: {
		/** The parent owns it and loads it. */
		series: RatingHistorySeries;
		/**
		 * The viewer can open these matches: true on the Ratings tab and the viewer's own profile.
		 * The backend shows a match page only to its players, so anyone else's points stay unlinked.
		 */
		linkMatches: boolean;
		/**
		 * The format the page's picker shows (frontend#408), which also drives the tile and Stats.
		 * Left out, the chart shows the format of the newest change.
		 */
		format?: RatingFormat;
		/**
		 * The time range the page keeps (frontend#566), All time when left out. A range the data does
		 * not offer shows the shortest offered range longer than it.
		 */
		range?: ChartRange;
		/** Called with each range the player picks. The range select only shows with it. */
		onrange?: (range: ChartRange) => void;
		/** The moment ranges count back from. A seam for tests. */
		now?: () => Date;
	} = $props();

	const uid = $props.id();

	const items = $derived(mainFormatChanges(series.items));
	const formats = $derived(chartFormats(items));
	const format = $derived(
		picked ? (formats.includes(picked) ? picked : null) : defaultChartFormat(items)
	);
	// The whole history in the format: the removed note and the ranges on offer read it.
	const whole = $derived(format ? chartSeries(items, format) : { rows: [], segments: [] });
	const newest = $derived(whole.rows.at(-1) ?? null);
	// One reading of now, taken when the history, the format or the range changes, so the ranges on
	// offer and the points kept always count back from the same moment.
	const moment = $derived.by(() => {
		void whole;
		void range;
		return now();
	});
	const offered = $derived(offeredRanges(whole.segments.flat(), moment));
	const span = $derived(shownRange(range, offered));
	// Only the changes the backend sent from the range's cutoff on. Nothing is worked out.
	const shown = $derived(
		format ? chartSeries(inRange(items, span, moment), format) : { rows: [], segments: [] }
	);

	function pickRange(value: ChartRange) {
		range = value;
		onrange?.(value);
	}

	// Keyboard focus and the pointer each keep their own point. Focus wins, so moving the mouse
	// never takes the ring or the tooltip off the point a keyboard player is on.
	const roving = new RovingFocus();
	const pointer = new ChartPointer(() => points.map((point) => point.x));
	const active = $derived(roving.focused ?? pointer.hovered);
	let width = $state(0);

	// The plot, in pixels. The width follows the column; the height is fixed. The line and its
	// dates take the first `HEIGHT` pixels, and the reliability strip the `STRIP_HEIGHT` under them.
	const HEIGHT = 192;
	const PAD = { top: 16, right: 16, bottom: 28 + STRIP_HEIGHT, left: 44 };

	const plotted = $derived(shown.segments.flat());
	// The table holds the same changes the chart is drawn from, removals included.
	const numbers = $derived(historyTable(shown.rows));
	const axis = $derived(plotted.length > 0 ? valueAxis(plotted.map((row) => row.value)) : null);
	const times = $derived(plotted.map((row) => Date.parse(row.recordedAt)));
	const xOf = $derived(
		scaleLinear(
			[Math.min(...times), Math.max(...times)],
			[PAD.left, Math.max(PAD.left, width - PAD.right)]
		)
	);
	const yOf = $derived(
		axis ? scaleLinear([axis.min, axis.max], [HEIGHT - PAD.bottom, PAD.top]) : () => 0
	);
	const points = $derived(
		plotted.map((row) => ({ row, x: xOf(Date.parse(row.recordedAt)), y: yOf(row.value) }))
	);
	const runs = $derived(
		shown.segments.map((segment) =>
			segment.map((row) => ({ x: xOf(Date.parse(row.recordedAt)), y: yOf(row.value) }))
		)
	);
	const tip = $derived(active === null ? null : (points[active] ?? null));

	// The reliability strip: one run per stretch of the same level, broken where the line breaks.
	const segmentOf = $derived(shown.segments.flatMap((segment, index) => segment.map(() => index)));
	const strip = $derived<ChartStripRun[]>(
		stripRuns(
			points.map((point, index) => ({
				x: point.x,
				key: point.row.reliabilityLevel,
				segment: segmentOf[index]
			})),
			PAD.left,
			Math.max(PAD.left, width - PAD.right)
		).map((run) => ({
			from: run.from,
			to: run.to,
			step: LEVEL_STEPS[run.key],
			word: LEVEL_LABELS[run.key],
			active: active !== null && active >= run.first && active <= run.last
		}))
	);

	// The linked points share one tab stop (a roving tabindex).
	const linked = $derived(
		points.flatMap((point, index) => (linkedMatch(point.row) ? [index] : []))
	);
	const stop = $derived(roving.stop(linked));

	// A new pick changes the format or the range, so a point kept from the last one never shows.
	$effect.pre(() => {
		void format;
		void span;
		untrack(() => {
			roving.reset();
			pointer.hovered = null;
		});
	});

	/** The match a row links to: only when the viewer can open it, and the row names one. */
	function linkedMatch(row: RatingChange): string | null {
		return linkMatches ? row.match : null;
	}

	/** "14 Nov 2026: 3.40, −0.05, Reliability Building", the name of a linked point. */
	function pointName(row: RatingChange): string {
		return `${formatRecordedAt(row.recordedAt)}: ${formatRating(row.value)}, ${changeText(row)}, Reliability ${LEVEL_LABELS[row.reliabilityLevel]}`;
	}

	// The point under the pointer, and its match when the viewer can open it. The plot's pointer
	// link follows it, so a click, Ctrl-click, middle-click or "Open link in new tab" anywhere on the
	// plot is the browser's own on a real link to the match the pointer shows.
	const pointed = $derived(pointer.hovered === null ? null : (points[pointer.hovered] ?? null));
	const pointedMatch = $derived(pointed ? linkedMatch(pointed.row) : null);

	let root = $state<HTMLElement | null>(null);

	// Try again is gone while it loads again, so put focus on the section around the chart once it
	// settles. A dropped retry (the player left the page) moves no focus.
	async function retry() {
		const section = root?.closest('section');
		if (!(await series.retry())) return;
		await tick();
		(section?.isConnected ? section : document.querySelector<HTMLElement>('h1[tabindex]'))?.focus();
	}

	const subject = 'This rating history';
	// What starts the chart, under an empty state when nothing has counted yet (frontend#787,
	// `nothingCounted`). Works on any player's page, so it never says "you".
	const UNLOCK = 'The chart starts with the first match that counts.';
</script>

<div bind:this={root} class="contents">
	{#if series.status === 'error'}
		<StatsAlert
			kind={series.errorKind}
			failed="{subject} didn't load."
			offline="{subject} needs a connection."
			onretry={retry}
		/>
	{:else if series.status === 'loading'}
		<LoadingState label="Loading rating history…" />
	{:else if series.status === 'ready' && format}
		<!-- min-w-0 here and on ChartFrame's figure: as grid items they would otherwise keep the
		     drawn SVG's width as their smallest size, so the chart could never narrow after it was
		     drawn wide. -->
		<div class="grid min-w-0 gap-4" data-testid="rating-history-chart">
			{#if onrange && offered.length > 1}
				<div class="grid max-w-md gap-2" data-testid="chart-range">
					<label for="{uid}-range" class="text-base font-semibold text-secondary">Time range</label>
					<NativeSelect
						id="{uid}-range"
						bind:value={() => span, (value) => pickRange(value as ChartRange)}
					>
						{#each CHART_RANGES as option (option.value)}
							{#if offered.includes(option.value)}
								<NativeSelectOption value={option.value}>{option.label}</NativeSelectOption>
							{/if}
						{/each}
					</NativeSelect>
				</div>
			{/if}

			{#if newest?.kind === 'removed'}
				<!-- A recount took this rating away, so there is no current reliability to show. -->
				<p class="max-w-md text-sm text-muted" data-testid="chart-removed">
					{CHANGE_KINDS.removed.text}
				</p>
			{/if}

			{#if plotted.length === 0}
				<p class="max-w-md text-muted" data-testid="chart-range-empty">
					<!-- A removal in the range is a change, but not a point. -->
					{shown.rows.length > 0 ? rangeNothingText(span) : rangeEmptyText(format, span)}
				</p>
			{:else}
				<ChartSummary text={historySummary(plotted, format)} />
				<ChartFrame
					caption="{FORMAT_LABELS[format]} rating over time, {plotted.length} {plotted.length === 1
						? 'change'
						: 'changes'}. {levelSummary(plotted)}"
					height={HEIGHT + STRIP_HEIGHT}
					pad={PAD}
					label={linked.length > 0 ? `${FORMAT_LABELS[format]} rating points` : undefined}
					{pointer}
					bind:width
					data-testid="rating-chart"
					data-format={format}
				>
					{#snippet children(plot)}
						{#if axis}
							<g aria-hidden="true">
								<ChartValueAxis {plot} ticks={axis.ticks} y={yOf} format={formatRating} />
								<!-- The dates stay under the line, above the strip. -->
								<ChartXLabels
									plot={{ ...plot, height: HEIGHT }}
									labels={[
										{
											x: plot.left,
											text: formatRecordedAt(plotted[0].recordedAt),
											anchor: 'start'
										},
										...(plotted.length > 1
											? [
													{
														x: plot.right,
														text: formatRecordedAt(plotted[plotted.length - 1].recordedAt),
														anchor: 'end' as const
													}
												]
											: [])
									]}
								/>
								{#if tip}
									<!-- Down through the strip, to the level of the active point. -->
									<ChartGuide plot={{ ...plot, bottom: HEIGHT + 32 }} x={tip.x} />
								{/if}
								<ChartLine {runs} />
								<ChartStrip
									top={HEIGHT}
									left={plot.left}
									right={plot.right}
									label="Reliability"
									runs={strip}
								/>
							</g>
							{#each points as point, index (index)}
								{const code = $derived(linkedMatch(point.row))}
								{#if code}
									<ChartLink
										bind:element={roving.elements[index]}
										href={resolve('/matches/[code]', { code })}
										aria-label={pointName(point.row)}
										tabindex={index === stop ? 0 : -1}
										class="pointer-events-none outline-none"
										data-testid="chart-point"
										onfocus={() => roving.enter(index)}
										onblur={() => roving.leave()}
										onkeydown={(event) => roving.keydown(event, linked, index)}
									>
										<ChartPoint
											x={point.x}
											y={point.y}
											tone={pointTone(point.row.delta)}
											active={active === index}
										/>
									</ChartLink>
								{:else}
									<g
										aria-hidden="true"
										data-testid="chart-point"
										onpointerenter={() => (pointer.hovered = index)}
									>
										<ChartPoint
											x={point.x}
											y={point.y}
											tone={pointTone(point.row.delta)}
											active={active === index}
										/>
									</g>
								{/if}
							{/each}
							{#if pointedMatch}
								<!-- The pointer's link: one real link over the plot to the match of the point the
								     pointer is nearest. An SVG link, so it lies over the points inside the same SVG.
								     Keyboard and screen reader players use the points' own links instead. A mouse
								     down takes no focus, so focus never sits on a link hidden from screen readers;
								     the click still opens the link. -->
								<ChartLink
									href={resolve('/matches/[code]', { code: pointedMatch })}
									tabindex={-1}
									aria-hidden="true"
									data-testid="chart-pointer-link"
									onmousedown={(event) => event.preventDefault()}
								>
									<rect
										x="0"
										y="0"
										width={plot.width}
										height={plot.height}
										class="fill-transparent"
									/>
								</ChartLink>
							{/if}
						{/if}
					{/snippet}
					{#snippet tooltip()}
						{#if tip}
							<ChartTooltip x={tip.x} {width}>
								<span class="font-semibold text-secondary tabular-nums">
									{formatRating(tip.row.value)}
									<span class={['ms-1 font-normal', deltaClass(tip.row.delta) || 'text-muted']}>
										{changeText(tip.row)}
									</span>
								</span>
								<span class="text-muted">{formatRecordedAt(tip.row.recordedAt)}</span>
								<ReliabilityMeter level={tip.row.reliabilityLevel} />
							</ChartTooltip>
						{/if}
					{/snippet}
				</ChartFrame>

				<!-- What the point colors mean (frontend#567), only while the plot is drawn. -->
				{#if width > 0 && axis}
					<ChartKey entries={CHART_KEY} />
				{/if}

				<ChartNumbers
					caption="{FORMAT_LABELS[format]} rating changes, newest first"
					columns={numbers.columns}
					rows={numbers.rows}
				/>
				<ChartHowLink href={HOW_RATINGS_WORK_URL} />
			{/if}

			{#if series.truncated}
				<p class="max-w-md text-sm text-muted">Showing the latest 500 changes.</p>
			{/if}
		</div>
	{:else if series.status === 'ready' && picked && formats.length > 0}
		<!-- A picked format with no rating change in the chart. -->
		<ChartUnlock
			text="No {FORMAT_LABELS[picked]} rating changes yet."
			unlock={nothingCounted(series.items, series.truncated, picked) ? UNLOCK : undefined}
		/>
	{:else if series.status === 'ready'}
		<!-- With the breakdown left out, a history with nothing to plot in Singles or Doubles but
		     points in the breakdown is not an empty one.
		     When the read stopped at the latest 500, older Singles or Doubles changes may exist,
		     so it never says "yet" then. -->
		<ChartUnlock
			text={formats.length === 0 && chartFormats(series.items).length > 0
				? series.truncated
					? 'No Singles or Doubles rating changes in the latest 500.'
					: 'No Singles or Doubles rating changes yet.'
				: 'No rating changes yet.'}
			unlock={nothingCounted(series.items, series.truncated) ? UNLOCK : undefined}
		/>
	{/if}
</div>
