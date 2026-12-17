<script lang="ts">
	import { tick, untrack } from 'svelte';
	import { resolve } from '$app/paths';
	import StatsAlert from './stats-alert.svelte';
	import { LoadingState } from '#lib/ui/loading-state/index.js';
	import { NativeSelect, NativeSelectOption } from '#lib/ui/native-select/index.js';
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
		mainFormatChanges,
		pointClass,
		scaleLinear,
		valueAxis
	} from './rating-history-chart.js';
	import type { RatingHistorySeries } from './rating-history-series.svelte.js';
	import { CHANGE_KINDS, FORMAT_LABELS, formatRating, formatRecordedAt } from './ratings.js';
	import type { RatingChange, RatingFormat } from './types.js';

	/**
	 * A player's rating history as a line, one format at a time. Only Singles and Doubles are
	 * charted. Our own SVG: see Decisions in plans/rating-history-chart/plan.md. It plots each change's
	 * value and shows its change as the backend sent them, and works no rating out.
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
	let focused = $state<number | null>(null);
	let hovered = $state<number | null>(null);
	const active = $derived(focused ?? hovered);
	let width = $state(0);

	// The plot, in pixels. The width follows the column; the height is fixed.
	const HEIGHT = 192;
	const PAD = { top: 16, right: 16, bottom: 28, left: 44 };

	const plotted = $derived(shown.segments.flat());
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
	const paths = $derived(
		shown.segments
			.filter((segment) => segment.length > 1)
			.map((segment) =>
				segment
					.map(
						(row, i) => `${i === 0 ? 'M' : 'L'}${xOf(Date.parse(row.recordedAt))},${yOf(row.value)}`
					)
					.join(' ')
			)
	);
	const tip = $derived(active === null ? null : (points[active] ?? null));

	// The linked points share one tab stop (a roving tabindex): Tab enters on one, and the arrow
	// keys, Home and End move between them, so a long history is not hundreds of tab stops.
	const linked = $derived(
		points.flatMap((point, index) => (linkedMatch(point.row) ? [index] : []))
	);
	let rover = $state<number | null>(null);
	const stop = $derived(rover !== null && linked.includes(rover) ? rover : (linked.at(-1) ?? null));
	// Svelte types an `<a>` as HTML even inside an SVG, where it is an SVG link. Both can focus.
	const anchors = $state<(HTMLAnchorElement | null)[]>([]);

	function rove(event: KeyboardEvent, index: number) {
		const at = linked.indexOf(index);
		const next =
			event.key === 'ArrowRight' || event.key === 'ArrowUp'
				? linked[Math.min(at + 1, linked.length - 1)]
				: event.key === 'ArrowLeft' || event.key === 'ArrowDown'
					? linked[Math.max(at - 1, 0)]
					: event.key === 'Home'
						? linked[0]
						: event.key === 'End'
							? linked.at(-1)
							: undefined;
		if (next === undefined) return;
		event.preventDefault();
		rover = next;
		anchors[next]?.focus();
	}

	// A new pick changes the format or the range, so a point kept from the last one never shows.
	$effect.pre(() => {
		void format;
		void span;
		untrack(() => {
			focused = null;
			hovered = null;
			rover = null;
		});
	});

	/** The match a row links to: only when the viewer can open it, and the row names one. */
	function linkedMatch(row: RatingChange): string | null {
		return linkMatches ? row.match : null;
	}

	/** "14 Nov 2026: 3.40, −0.05", the name of a linked point. */
	function pointName(row: RatingChange): string {
		return `${formatRecordedAt(row.recordedAt)}: ${formatRating(row.value)}, ${changeText(row)}`;
	}

	// The pointer only has to be nearest a point in x, never on it.
	function track(event: MouseEvent) {
		if (points.length === 0) return;
		const box = (event.currentTarget as SVGSVGElement).getBoundingClientRect();
		const x = event.clientX - box.left;
		let best = 0;
		for (let i = 1; i < points.length; i++) {
			if (Math.abs(points[i].x - x) < Math.abs(points[best].x - x)) best = i;
		}
		hovered = best;
	}

	// The point under the pointer, and its match when the viewer can open it. The plot's pointer
	// link follows it, so a click, Ctrl-click, middle-click or "Open link in new tab" anywhere on the
	// plot is the browser's own on a real link to the match the pointer shows.
	const pointed = $derived(hovered === null ? null : (points[hovered] ?? null));
	const pointedMatch = $derived(pointed ? linkedMatch(pointed.row) : null);

	// A pointer down on the plot sets its point, so a first tap lands on the pointer's link. A mouse
	// or pen press also blurs whatever had focus, as such a press on a plain area does natively: the
	// pointer link takes no focus on its mouse down, which would otherwise keep focus where it was.
	// A touch moves no focus natively (it may be the start of a scroll), so it blurs nothing.
	function press(event: PointerEvent) {
		lifted = null;
		track(event);
		if (event.pointerType === 'touch') return;
		const current = document.activeElement;
		if (current instanceof HTMLElement || current instanceof SVGElement) current.blur();
	}

	// A pointer that moves off the plot clears its point. A tap is different: a finger, or a pen
	// that cannot hover, leaves the plot as it lifts, before the tap's click. So a leave straight
	// after a lift by the same finger or pen keeps the point, and so does any touch leave; the point
	// then stays until the next press outside the chart. A mouse lift never leaves the plot, so a
	// mouse leave always clears. A touch the browser takes
	// for a scroll is cancelled, and that clears it.
	let lifted: number | null = null;

	function lift(event: PointerEvent) {
		lifted = event.pointerId;
	}

	function move(event: PointerEvent) {
		lifted = null;
		track(event);
	}

	function leave(event: PointerEvent) {
		const tap = event.pointerType !== 'mouse' && lifted === event.pointerId;
		lifted = null;
		if (!tap && event.pointerType !== 'touch') hovered = null;
	}

	let figure = $state<HTMLElement | null>(null);

	function pressOutside(event: PointerEvent) {
		if (hovered !== null && !(event.target instanceof Node && figure?.contains(event.target))) {
			hovered = null;
		}
	}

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
</script>

<svelte:document onpointerdown={pressOutside} />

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
		<!-- min-w-0 here and on the figure: as grid items they would otherwise keep the drawn SVG's
		     width as their smallest size, so the chart could never narrow after it was drawn wide. -->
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
				<figure
					bind:this={figure}
					class="relative min-w-0"
					bind:clientWidth={width}
					data-testid="rating-chart"
					data-format={format}
				>
					<figcaption class="sr-only">
						{FORMAT_LABELS[format]} rating over time, {plotted.length}
						{plotted.length === 1 ? 'change' : 'changes'}.
					</figcaption>
					{#if width > 0 && axis}
						<svg
							{width}
							height={HEIGHT}
							class="block overflow-visible"
							aria-hidden={linked.length > 0 ? undefined : 'true'}
							role={linked.length > 0 ? 'group' : undefined}
							aria-label={linked.length > 0 ? `${FORMAT_LABELS[format]} rating points` : undefined}
							onpointermove={move}
							onpointerup={lift}
							onpointerleave={leave}
							onpointercancel={() => (hovered = null)}
							onpointerdown={press}
						>
							<g aria-hidden="true">
								{#each axis.ticks as value (value)}
									<line
										x1={PAD.left}
										x2={width - PAD.right}
										y1={yOf(value)}
										y2={yOf(value)}
										class="stroke-line"
										stroke-width="1"
									/>
									<text
										x={PAD.left - 8}
										y={yOf(value)}
										text-anchor="end"
										dominant-baseline="middle"
										class="fill-faint text-xs tabular-nums"
									>
										{formatRating(value)}
									</text>
								{/each}
								<text x={PAD.left} y={HEIGHT - 8} text-anchor="start" class="fill-faint text-xs">
									{formatRecordedAt(plotted[0].recordedAt)}
								</text>
								{#if plotted.length > 1}
									<text
										x={width - PAD.right}
										y={HEIGHT - 8}
										text-anchor="end"
										class="fill-faint text-xs"
									>
										{formatRecordedAt(plotted[plotted.length - 1].recordedAt)}
									</text>
								{/if}
								{#if tip}
									<line
										x1={tip.x}
										x2={tip.x}
										y1={PAD.top}
										y2={HEIGHT - PAD.bottom}
										class="stroke-faint"
										stroke-width="1"
									/>
								{/if}
								{#each paths as d, index (index)}
									<path
										{d}
										class="fill-none stroke-secondary"
										stroke-width="2"
										stroke-linejoin="round"
										stroke-linecap="round"
									/>
								{/each}
							</g>
							{#each points as point, index (index)}
								{@const code = linkedMatch(point.row)}
								{#snippet mark()}
									<!-- A 24px target around an 8px point with a 2px ring in the page color. The point
								     is green for a rise, red for a fall, and the line's color for no change. -->
									<circle cx={point.x} cy={point.y} r="12" class="fill-transparent" />
									{#if active === index}
										<circle
											cx={point.x}
											cy={point.y}
											r="9"
											class="fill-none stroke-secondary"
											stroke-width="2"
										/>
									{/if}
									<circle
										cx={point.x}
										cy={point.y}
										r="4"
										class={[pointClass(point.row.delta), 'stroke-primary']}
										stroke-width="2"
									/>
								{/snippet}
								{#if code}
									<a
										bind:this={anchors[index]}
										href={resolve('/matches/[code]', { code })}
										aria-label={pointName(point.row)}
										tabindex={index === stop ? 0 : -1}
										class="pointer-events-none outline-none"
										data-testid="chart-point"
										onfocus={() => {
											focused = index;
											rover = index;
										}}
										onblur={() => (focused = null)}
										onkeydown={(event) => rove(event, index)}
									>
										{@render mark()}
									</a>
								{:else}
									<g
										aria-hidden="true"
										data-testid="chart-point"
										onpointerenter={() => (hovered = index)}
									>
										{@render mark()}
									</g>
								{/if}
							{/each}
							{#if pointedMatch}
								<!-- The pointer's link: one real link over the plot to the match of the point the
								     pointer is nearest. An SVG link, so it lies over the points inside the same SVG.
								     Keyboard and screen reader players use the points' own links instead. A mouse
								     down takes no focus, so focus never sits on a link hidden from screen readers;
								     the click still opens the link. -->
								<a
									href={resolve('/matches/[code]', { code: pointedMatch })}
									tabindex="-1"
									aria-hidden="true"
									data-testid="chart-pointer-link"
									onmousedown={(event) => event.preventDefault()}
								>
									<rect x="0" y="0" {width} height={HEIGHT} class="fill-transparent" />
								</a>
							{/if}
						</svg>
					{/if}
					{#if tip}
						<!-- The same words as a linked point's name, or the table, so it is hidden from
						     screen readers. -->
						<div
							aria-hidden="true"
							data-testid="chart-tooltip"
							class="pointer-events-none absolute top-0 grid gap-1 rounded-md border border-line bg-surface px-3 py-2 text-sm shadow-md"
							style:left={tip.x <= width / 2 ? `${tip.x + 16}px` : undefined}
							style:right={tip.x > width / 2 ? `${width - tip.x + 16}px` : undefined}
						>
							<span class="font-semibold text-secondary tabular-nums">
								{formatRating(tip.row.value)}
								<span class={['ms-1 font-normal', deltaClass(tip.row.delta) || 'text-muted']}>
									{changeText(tip.row)}
								</span>
							</span>
							<span class="text-muted">{formatRecordedAt(tip.row.recordedAt)}</span>
						</div>
					{/if}
				</figure>

				<!-- What the point colors mean (frontend#567), only while the plot is drawn. Hidden from
			     screen readers: the colors add nothing they don't already get from the linked points'
			     names, the caption and the change list. -->
				{#if width > 0 && axis}
					<ul aria-hidden="true" class="flex flex-wrap gap-x-4 gap-y-1" data-testid="chart-key">
						{#each CHART_KEY as entry (entry.label)}
							<li class="flex items-center gap-2 text-sm text-muted">
								<span class={['size-2.5 shrink-0 rounded-full', entry.swatch]}></span>
								{entry.label}
							</li>
						{/each}
					</ul>
				{/if}
			{/if}

			{#if series.truncated}
				<p class="max-w-md text-sm text-muted">Showing the latest 500 changes.</p>
			{/if}
		</div>
	{:else if series.status === 'ready' && picked && formats.length > 0}
		<!-- A picked format with no rating change in the chart. -->
		<p class="max-w-md text-muted">No {FORMAT_LABELS[picked]} rating changes yet.</p>
	{:else if series.status === 'ready'}
		<!-- With the breakdown left out, a history with nothing to plot in Singles or Doubles but
		     points in the breakdown is not an empty one.
		     When the read stopped at the latest 500, older Singles or Doubles changes may exist,
		     so it never says "yet" then. -->
		<p class="max-w-md text-muted">
			{formats.length === 0 && chartFormats(series.items).length > 0
				? series.truncated
					? 'No Singles or Doubles rating changes in the latest 500.'
					: 'No Singles or Doubles rating changes yet.'
				: 'No rating changes yet.'}
		</p>
	{/if}
</div>
