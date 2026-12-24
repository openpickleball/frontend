<script lang="ts">
	import { tick, untrack } from 'svelte';
	import type { MatchFormat } from '#lib/domain/index.js';
	import { watchSameAccount } from '#lib/features/auth/index.js';
	import { Button } from '#lib/ui/button/index.js';
	import { Label } from '#lib/ui/label/index.js';
	import { LoadingState } from '#lib/ui/loading-state/index.js';
	import { Switch } from '#lib/ui/switch/index.js';
	import { fetchMyInsights } from './fetch-my-insights.js';
	import {
		hasCardStats,
		playerCard,
		type CardPicture,
		type PlayerCardStats
	} from './player-card.js';
	import { fetchPlayerStats } from './services.js';
	import ShareCardDialog from './share-card-dialog.svelte';
	import { nameOrNull } from './share-card.js';
	import { PlayerStatsView, type StatsFetcher } from './stats.svelte.js';
	import type { InsightsSummary, Rating } from './types.js';

	const { stillSameAccount } = watchSameAccount();

	/**
	 * The dialog that shares your player card (frontend#922): the share dialog with a switch for
	 * each part a player may leave off. What is off, or not loaded, is never given to the card, so
	 * it is not in the picture, its description or what is shared. The choices are not kept: each
	 * opening starts the same way.
	 */
	let {
		ratings,
		code,
		name,
		city,
		region,
		picture,
		open = $bindable(false),
		onCloseAutoFocus,
		fetchStats = fetchPlayerStats,
		fetchInsights = fetchMyInsights,
		sameAccount = stillSameAccount
	}: {
		/** Your Doubles and Singles ratings, in the order to draw them: one or two. */
		ratings: readonly Rating[];
		/** Your own code, to read your stats with. It is never on the card. */
		code: string;
		name: string | null;
		city: string;
		region: string;
		/** The address of your profile picture, or null when you have none. */
		picture: string | null;
		open?: boolean;
		/** Where focus goes when the dialog closes. Call `preventDefault()` to take it. */
		onCloseAutoFocus?: (event: Event) => void;
		/** Tests pass their own. */
		fetchStats?: StatsFetcher;
		fetchInsights?: (format: MatchFormat) => Promise<InsightsSummary>;
		sameAccount?: () => Promise<boolean>;
	} = $props();

	let showPicture = $state(true);
	let showName = $state(true);
	let showPlace = $state(false);
	let showStats = $state(true);

	const shownName = $derived(nameOrNull(name));
	const place = $derived([city, region].filter(Boolean).join(', '));

	// The stats and the best runs come from two routes. They show together or not at all, so a
	// missing figure never looks like a zero.
	const view = new PlayerStatsView(async (player): Promise<PlayerCardStats | null> => {
		const reading = Promise.all(ratings.map(({ format }) => fetchInsights(format as MatchFormat)));
		// Waited for below, unless the stats fail or have nothing to show.
		reading.catch(() => {});
		const stats = await fetchStats(player);
		if (!stats || !hasCardStats(ratings, { ...stats, bestRuns: {} })) return null;
		const summaries = await reading;
		// The best runs answer for whoever the cookie signs in, and another tab can change that.
		if (!(await sameAccount())) return null;
		const bestRuns: PlayerCardStats['bestRuns'] = {};
		for (const { format, streaks } of summaries) bestRuns[format] = streaks.bestWin;
		return { ...stats, bestRuns };
	});
	// The view holds what the fetcher above gave it.
	const stats = $derived(view.stats as PlayerCardStats | null);
	const hasStats = $derived(hasCardStats(ratings, stats));

	let image = $state.raw<CardPicture | null>(null);
	let pictureFailed = $state(false);

	// Each opening starts over: the switches, the stats and the picture. A close, or another
	// player, drops the answers that are still out.
	$effect(() => {
		if (!open) return;
		showPicture = showName = showStats = true;
		showPlace = false;
		const player = code;
		untrack(() => void view.load(player));
		return () => view.cancel();
	});
	$effect(() => {
		if (!open || !picture) return;
		const loading = new Image();
		let live = true;
		loading.src = picture;
		loading.decode().then(
			() => {
				if (live) image = loading;
			},
			() => {
				if (live) pictureFailed = true;
			}
		);
		return () => {
			live = false;
			image = null;
			pictureFailed = false;
		};
	});

	const card = $derived(
		playerCard({
			ratings,
			stats: showStats ? stats : null,
			name: showName ? shownName : null,
			place: showPlace ? place : null,
			picture: showPicture ? image : null
		})
	);

	let switches = $state<HTMLElement | null>(null);
	let pictureRow = $state<HTMLElement | null>(null);
	let statsRow = $state<HTMLElement | null>(null);

	// A row that leaves the page hands its focus on: the stats row's to its own switch, and any
	// other to the first switch there is.
	$effect.pre(() => {
		if (pictureFailed) untrack(() => handOn(pictureRow));
	});
	$effect.pre(() => {
		if (view.status === 'ready' || view.status === 'hidden') {
			untrack(() => handOn(statsRow, '#player-card-stats'));
		}
	});

	async function handOn(row: HTMLElement | null, own = '') {
		if (!row?.contains(document.activeElement)) return;
		await tick();
		const find = (what: string) => switches?.querySelector<HTMLElement>(what);
		((own && find(own)) || find('[role="switch"]'))?.focus();
	}

	function retry() {
		void view.retry();
		// Try again goes while they load.
		statsRow?.focus();
	}
</script>

<ShareCardDialog
	{card}
	name={null}
	bind:open
	{onCloseAutoFocus}
	note={{
		share:
			'Nothing leaves this device until you tap Share. The post links to openpb.org and never shows your OPEN Code.',
		more: "Once you share a card, you can't take it back."
	}}
>
	{#snippet controls()}
		<!-- Rows as high as a switch's 44px target, so the targets never meet. -->
		<div class="grid" bind:this={switches}>
			{#if picture && !pictureFailed}
				<div class="flex min-h-11 items-center justify-between gap-4" bind:this={pictureRow}>
					<Label for="player-card-picture">Show my picture</Label>
					<Switch id="player-card-picture" bind:checked={showPicture} />
				</div>
			{/if}
			{#if shownName}
				<div class="flex min-h-11 items-center justify-between gap-4">
					<Label for="player-card-name">Show my name</Label>
					<Switch id="player-card-name" bind:checked={showName} />
				</div>
			{/if}
			{#if place}
				<div class="flex min-h-11 items-center justify-between gap-4">
					<Label for="player-card-place">Show my city and region</Label>
					<Switch id="player-card-place" bind:checked={showPlace} />
				</div>
			{/if}
			{#if hasStats}
				<div class="flex min-h-11 items-center justify-between gap-4">
					<Label for="player-card-stats">Show my stats</Label>
					<Switch id="player-card-stats" bind:checked={showStats} />
				</div>
			{:else if view.status === 'loading' || view.status === 'error'}
				<!-- @container, so Try again keeps its shape when large text wraps it. -->
				<div
					class="@container min-h-11 content-center outline-none"
					tabindex="-1"
					bind:this={statsRow}
					data-testid="card-stats"
				>
					{#if view.status === 'loading'}
						<LoadingState label="Loading your stats…" />
					{:else}
						<div class="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-2">
							<p role="alert" class="text-muted">
								Your stats didn't load. You can share the card without them.
							</p>
							<Button variant="outline" size="sm" onclick={retry}>Try again</Button>
						</div>
					{/if}
				</div>
			{/if}
		</div>
	{/snippet}
</ShareCardDialog>
