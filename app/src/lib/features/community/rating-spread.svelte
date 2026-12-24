<script lang="ts">
	import { onMount, tick, untrack } from 'svelte';
	import { session } from '#lib/features/auth/index.js';
	import { StatsAlert, fetchRatings, ownPlayerCode } from '#lib/features/players/index.js';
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
	 *
	 * The ratings belong to who was signed in when they were asked for, so they are kept with that
	 * mark and show only while it is current. The code is read each time, from the backend, and never
	 * taken from `myCode`: when the account changes, this runs before the layout forgets the old one.
	 */
	let {
		format,
		readCode = () => ownPlayerCode(null),
		fetch = fetchRatingSpreads,
		readRatings = fetchRatings
	}: {
		format: RatingSpread['format'];
		/** Seams for tests. `readCode` gives null for an account with no player. */
		readCode?: () => Promise<string | null>;
		fetch?: () => Promise<RatingSpread[]>;
		readRatings?: (code: string) => Promise<OwnRatings>;
	} = $props();

	/** Somebody is signed in here, and is not on their way out. */
	const present = () => session.isSignedIn && !session.signOutPending && !session.deleting;

	let mounted = true;
	const charts = new StatRead(untrack(() => fetch));
	const own = new StatRead(async () => {
		const mark = session.mark();
		const code = await readCode();
		// The player can be gone by now, or somebody else be here. Ask nothing for them then.
		if (!mounted || !present() || !session.isCurrent(mark)) throw new Error('The player left.');
		return { mark, ratings: code === null ? null : await readRatings(code) };
	});
	onMount(() => {
		void charts.load();
		return () => {
			mounted = false;
			charts.cancel();
			own.cancel();
		};
	});

	/** The own read's answer, if it is for who is signed in here now. */
	const mine = $derived.by(() => {
		// `isCurrent` is not reactive. It changes only together with one of these.
		void [session.isSignedIn, session.email];
		return own.value && session.isCurrent(own.value.mark) ? own.value : null;
	});
	// While the player is leaving, or nobody is signed in, the read is waiting and has not failed.
	const ownStatus = $derived(
		mine ? 'ready' : present() && own.status === 'error' ? 'error' : 'loading'
	);

	// Read the ratings on opening, when somebody signs in, and when a sign out or a deletion that was
	// under way is over and the player is still here. Ratings already there for them stay.
	$effect(() => {
		void session.email;
		if (!present()) return;
		untrack(() => {
			if (!mine) void own.load();
		});
	});

	// Hold the section until both reads have settled, once: a later read of the ratings alone leaves
	// the chart where it is. Nothing waits for the ratings of a player who is leaving.
	let held = $state(true);
	$effect(() => {
		if (charts.status !== 'loading' && (ownStatus !== 'loading' || !present())) held = false;
	});
	async function reload(): Promise<boolean> {
		held = true;
		const [kept] = await Promise.all([charts.load(), present() ? own.load() : null]);
		return kept;
	}

	const spread = $derived(charts.value?.find((one) => one.format === format));
	const place = $derived(spread && mine ? placeOf(spread, mine.ratings) : null);
	const shown = $derived(!held && spread && !spread.sparse ? spread : null);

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
	{const text = $derived(placeText(from, place))}
	{const help = $derived(placeHelp(from, place))}
	{#if text}
		<div class="grid max-w-md grid-cols-1 gap-2">
			<p>{text}</p>
			{#if help}<p class="text-muted">{help}</p>{/if}
		</div>
	{/if}
{/snippet}

<Section bind:ref={root} title={SPREAD_TITLE} tabindex={-1} class="outline-none" {tag}>
	{#if held}
		<LoadingState label="Loading how ratings are spread…" />
	{:else if charts.status === 'error'}
		<StatsAlert
			kind={charts.errorKind}
			failed="How ratings are spread didn't load."
			offline="How ratings are spread needs a connection."
			onretry={() => retry(reload)}
		/>
	{:else if shown}
		<div class="grid min-w-0 grid-cols-1 gap-4">
			<ChartSummary text={spreadSummary(shown)} />
			{#if ownStatus === 'loading'}
				<LoadingState label="Loading your rating…" />
			{:else if ownStatus === 'error'}
				<StatsAlert
					kind={own.errorKind}
					failed="Your rating didn't load, so the chart can't show where you are."
					offline="Your rating needs a connection."
					onretry={() => retry(() => own.retry())}
				/>
			{:else}
				{@render yours(shown)}
			{/if}
			<p class="max-w-md">{SPREAD_HOW_TO_READ}</p>
			<SpreadChart spread={shown} value={place?.kind === 'here' ? place.value : null} />
			<ChartNumbers {...spreadTable(shown, place)} />
			<p class="max-w-md text-sm text-muted">{spreadNote(shown)}</p>
		</div>
	{:else}
		<div class="grid min-w-0 grid-cols-1 gap-4">
			<ChartUnlock {...spreadUnlock(spread)} />
			{#if spread}{@render yours(spread)}{/if}
		</div>
	{/if}
</Section>
