<script lang="ts">
	import { tick, untrack } from 'svelte';
	import CircleAlertIcon from '@lucide/svelte/icons/circle-alert';
	import WifiOffIcon from '@lucide/svelte/icons/wifi-off';
	import { resolve } from '$app/paths';
	import { Alert, AlertAction, AlertDescription, AlertTitle } from '#lib/ui/alert/index.js';
	import { Badge } from '#lib/ui/badge/index.js';
	import { Button } from '#lib/ui/button/index.js';
	import { LoadingState } from '#lib/ui/loading-state/index.js';
	import { Segmented } from '#lib/ui/segmented/index.js';
	import {
		Table,
		TableBody,
		TableCaption,
		TableCell,
		TableHead,
		TableHeader,
		TableRow
	} from '#lib/ui/table/index.js';
	import {
		changeText,
		chartFormats,
		chartSeries,
		defaultChartFormat,
		mainFormatChanges,
		scaleLinear,
		valueAxis
	} from './rating-history-chart.js';
	import type { FormatChoice } from './format-choice.svelte.js';
	import type { RatingHistorySeries } from './rating-history-series.svelte.js';
	import {
		CHANGE_KINDS,
		FORMAT_LABELS,
		formatRating,
		formatRecordedAt,
		formatReliability
	} from './ratings.js';
	import type { RatingChange, RatingFormat } from './types.js';

	/**
	 * A player's rating history as a line, one format at a time, with a table of the same changes.
	 * Our own SVG: see Decisions in plans/rating-history-chart/plan.md. It plots each change's
	 * value and shows its change as the backend sent them, and works no rating out.
	 */
	let {
		series,
		linkMatches,
		variant,
		breakdown = true,
		reliability = true,
		choice
	}: {
		/** The parent owns it and loads it. */
		series: RatingHistorySeries;
		/**
		 * The viewer can open these matches: true on the Ratings tab and the viewer's own profile.
		 * The backend shows a match page only to its players, so anyone else's points stay unlinked.
		 */
		linkMatches: boolean;
		/**
		 * `tab`: the Ratings tab, where the list below already says when there is nothing to show.
		 * `profile`: a player's profile, which says it here.
		 */
		variant: 'tab' | 'profile';
		/**
		 * Chart the doubles breakdown (mixed, women's and men's doubles) too. Off charts only Singles
		 * and Doubles, as a profile at `/players/[code]` does: the switcher, the format it opens on, the
		 * table, the reliability line and the Demonstration label then read only those changes.
		 */
		breakdown?: boolean;
		/**
		 * Show reliability: the newest one next to the chart, in the tooltip and as a table column.
		 * Off shows none, as a profile at `/players/[code]` does, which shows it once, on the tiles.
		 * The line that says a recount removed the rating stays.
		 */
		reliability?: boolean;
		/**
		 * The format the page shares with Stats (frontend#398). The chart then shows that format,
		 * and carries the one switcher only when the choice says so (`switcherIn`). Without it the
		 * chart has its own switcher.
		 */
		choice?: FormatChoice;
	} = $props();

	const items = $derived(breakdown ? series.items : mainFormatChanges(series.items));
	const formats = $derived(chartFormats(items));
	let chosen = $state<RatingFormat | null>(null);
	const format = $derived(
		choice
			? choice.format !== null && formats.includes(choice.format)
				? choice.format
				: null
			: chosen !== null && formats.includes(chosen)
				? chosen
				: defaultChartFormat(items)
	);
	const shown = $derived(format ? chartSeries(items, format) : { rows: [], segments: [] });
	const newest = $derived(shown.rows.at(-1) ?? null);
	// The table's Match column, only when some row in the format links to its match.
	const matchColumn = $derived(shown.rows.some((row) => linkedMatch(row) !== null));
	const demonstration = $derived(items.some((change) => change.demonstration));
	const options = $derived(formats.map((value) => ({ value, label: FORMAT_LABELS[value] })));

	// The switcher, here or in Stats. Its options can include a format with stats but no change.
	const ownSwitcher = $derived(choice ? choice.switcherIn === 'chart' : formats.length > 1);
	const switcherOptions = $derived(
		choice ? choice.options.map((value) => ({ value, label: FORMAT_LABELS[value] })) : options
	);

	let asTable = $state(false);
	// Keyboard focus and the pointer each keep their own point. Focus wins, so moving the mouse
	// never takes the ring or the tooltip off the point a keyboard player is on.
	let focused = $state<number | null>(null);
	let hovered = $state<number | null>(null);
	const active = $derived(focused ?? hovered);
	let width = $state(0);

	const uid = $props.id();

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

	// A pick in Stats changes the format too, so a point kept from the last format never shows.
	$effect.pre(() => {
		void format;
		untrack(() => {
			focused = null;
			hovered = null;
			rover = null;
		});
	});

	function choose(value: string) {
		if (choice) choice.chosen = value as RatingFormat;
		else chosen = value as RatingFormat;
		focused = null;
		hovered = null;
		rover = null;
	}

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

	const own = $derived(variant === 'tab');
	const subject = $derived(own ? 'The chart' : 'This rating history');
</script>

<svelte:document onpointerdown={pressOutside} />

<div bind:this={root} class="contents">
	{#if series.status === 'error'}
		<Alert variant={series.errorKind === 'network' ? 'default' : 'destructive'}>
			{#if series.errorKind === 'network'}
				<WifiOffIcon aria-hidden="true" />
				<AlertTitle>You're offline.</AlertTitle>
				<AlertDescription>{subject} needs a connection. Check it, then try again.</AlertDescription>
			{:else}
				<CircleAlertIcon aria-hidden="true" />
				<AlertTitle>{subject} didn't load.</AlertTitle>
				<AlertDescription>
					{series.errorKind === 'throttled'
						? 'Too many requests in a short time. Wait a minute, then try again.'
						: 'Something went wrong on our side. Wait a moment, then try again.'}
				</AlertDescription>
			{/if}
			<AlertAction>
				<Button variant="outline" size="sm" onclick={retry}>Try again</Button>
			</AlertAction>
		</Alert>
	{:else if series.status === 'loading'}
		<LoadingState label={own ? 'Loading the chart…' : 'Loading rating history…'} />
	{:else if series.status === 'ready' && format}
		<!-- min-w-0 here and on the figure: as grid items they would otherwise keep the drawn SVG's
		     width as their smallest size, so the chart could never narrow after it was drawn wide. -->
		<div class="grid min-w-0 gap-4" data-testid="rating-history-chart">
			<div class="flex flex-wrap items-end justify-between gap-4">
				{#if ownSwitcher && switcherOptions.length > 1}
					<Segmented
						name="{uid}-format"
						label="Format"
						options={switcherOptions}
						class="flex-wrap"
						bind:value={() => format ?? '', choose}
					/>
				{:else}
					<p class="grid max-w-md gap-1">
						<span class="label">Format</span>
						<span class="font-medium text-secondary" data-testid="chart-format">
							{FORMAT_LABELS[format]}
						</span>
					</p>
				{/if}
				{#if demonstration}
					<Badge variant="outline">Demonstration</Badge>
				{/if}
			</div>

			{#if newest?.kind === 'removed'}
				<!-- A recount took this rating away, so there is no current reliability to show. -->
				<p class="max-w-md text-sm text-muted" data-testid="chart-reliability">
					{CHANGE_KINDS.removed.text.split('. ')[0]}.
				</p>
			{:else if newest && reliability}
				<p class="grid max-w-md gap-1 text-sm text-muted" data-testid="chart-reliability">
					<span>Reliability: {formatReliability(newest.reliability)}</span>
					{#if newest.importedReliability !== null}
						<span>
							Reliability from an external rating: {formatReliability(newest.importedReliability)}
						</span>
					{/if}
				</p>
			{/if}

			{#if asTable}
				<Table region="{FORMAT_LABELS[format]} rating history table">
					<TableCaption class="sr-only">
						{FORMAT_LABELS[format]} rating history, newest first
					</TableCaption>
					<TableHeader>
						<TableRow>
							<TableHead scope="col">Date</TableHead>
							<TableHead scope="col">Rating</TableHead>
							<TableHead scope="col">Change</TableHead>
							{#if reliability}
								<TableHead scope="col">Reliability</TableHead>
							{/if}
							{#if matchColumn}
								<TableHead scope="col">Match</TableHead>
							{/if}
						</TableRow>
					</TableHeader>
					<TableBody>
						{#each shown.rows.toReversed() as row, index (index)}
							{@const code = linkedMatch(row)}
							<TableRow>
								<TableCell>
									<time datetime={row.recordedAt}>{formatRecordedAt(row.recordedAt)}</time>
								</TableCell>
								<TableCell class="tabular-nums">{formatRating(row.value)}</TableCell>
								<TableCell class="tabular-nums">{changeText(row)}</TableCell>
								{#if reliability}
									<TableCell class="tabular-nums">{formatReliability(row.reliability)}</TableCell>
								{/if}
								{#if matchColumn}
									<TableCell>
										{#if code}
											<a
												href={resolve('/matches/[code]', { code })}
												class="text-secondary underline underline-offset-4"
											>
												Open<span class="sr-only"> the match of {pointName(row)}</span>
											</a>
										{/if}
									</TableCell>
								{/if}
							</TableRow>
						{/each}
					</TableBody>
				</Table>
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
						{plotted.length === 1 ? 'change' : 'changes'}. Show as table lists each one.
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
									<!-- A 24px target around an 8px point with a 2px ring in the page color. -->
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
										class="fill-secondary stroke-primary"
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
								<span class="ms-1 font-normal text-muted">{changeText(tip.row)}</span>
							</span>
							<span class="text-muted">{formatRecordedAt(tip.row.recordedAt)}</span>
							{#if reliability}
								<span class="text-muted">
									Reliability: {formatReliability(tip.row.reliability)}
								</span>
							{/if}
						</div>
					{/if}
				</figure>
			{/if}

			{#if series.truncated}
				<p class="max-w-md text-sm text-muted">Showing the latest 500 changes.</p>
			{/if}

			<div>
				<Button
					variant="outline"
					size="sm"
					aria-pressed={asTable}
					onclick={() => (asTable = !asTable)}
				>
					Show as table
				</Button>
			</div>
		</div>
	{:else if series.status === 'ready' && choice?.format && formats.length > 0}
		<!-- Picked in Stats: a format with counted matches but no rating change in the chart. -->
		<p class="max-w-md text-muted">No {FORMAT_LABELS[choice.format]} rating changes yet.</p>
	{:else if series.status === 'ready' && !own}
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
