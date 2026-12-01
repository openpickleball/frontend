<script lang="ts">
	import { onDestroy, untrack } from 'svelte';
	import { resolve } from '$app/paths';
	import { ROUTES } from '#lib/domain/index.js';
	import {
		MyRatings,
		PlayerStatsView,
		RatingsCard,
		RecordStrip,
		myCode
	} from '#lib/features/players/index.js';
	import ArrowRightIcon from '@lucide/svelte/icons/arrow-right';
	import CircleAlertIcon from '@lucide/svelte/icons/circle-alert';
	import WifiOffIcon from '@lucide/svelte/icons/wifi-off';
	import { Alert, AlertAction, AlertDescription, AlertTitle } from '#lib/ui/alert/index.js';
	import { Button } from '#lib/ui/button/index.js';
	import { LoadingState } from '#lib/ui/loading-state/index.js';
	import { Section } from '#lib/ui/section/index.js';
	import { MatchListView } from '../list-view.svelte.js';
	import { keepScroll } from '../keep-scroll.svelte.js';
	import { matchesQuery } from '../filter.js';
	import { needsYou } from '../needs-you.svelte.js';
	import CodeGate from './code-gate.svelte';
	import EmptyMatches from './empty-matches.svelte';
	import LoadError from './load-error.svelte';
	import MatchList from './match-list.svelte';

	/** How many rows Needs you shows. Home stays short by design: "See all" has the rest. */
	const SHOWN = 3;

	let {
		ratings = new MyRatings(),
		stats = new PlayerStatsView()
	}: {
		/** The player's current ratings. For tests: the page loads the real ones. */
		ratings?: MyRatings;
		/** The player's record per format. For tests: the page loads the real one. */
		stats?: PlayerStatsView;
	} = $props();

	// The newest page of the player's matches, to tell a player with no matches yet.
	const view = new MatchListView();
	onDestroy(() => {
		view.cancel();
		ratings.cancel();
		stats.cancel();
	});

	$effect(() => {
		const code = myCode.code;
		if (myCode.status === 'ready' && code) {
			untrack(() => {
				void view.load(code);
				void needsYou.load();
				void ratings.load(code);
				void stats.load(code);
			});
		}
	});

	const firstName = $derived(myCode.displayName?.trim().split(/\s+/)[0] ?? '');
	const greeting = $derived(firstName ? `Hi, ${firstName}` : 'Home');

	// The matches part fails as a whole only when the history does. If just Needs you fails, its
	// section still shows, with a small notice where the rows would be. Retrying only Needs you does
	// not put the whole part back to loading. The ratings and the record load on their own.
	let retryingNeeds = $state(false);
	const status = $derived(
		view.status === 'error'
			? 'error'
			: view.status === 'loading' || (needsYou.status === 'loading' && !retryingNeeds)
				? 'loading'
				: 'ready'
	);
	// Back on Home, the page is back where the player left it once its matches, and the ratings and
	// the record above them, have loaded, so it has its full height.
	keepScroll('home', () => status !== 'loading' && !ratings.loading && stats.status !== 'loading');
	const needsFailed = $derived(needsYou.status === 'error');
	const offline = $derived(view.offline || (needsYou.offline && !retryingNeeds));

	// What needs the player, oldest first: the same list as the nav badge and the Needs you filter.
	// A confirm or vouch on a match page updates the cache, so the match leaves the list at once.
	const needs = $derived(needsYou.matches);
	const needsShown = $derived(needs.slice(0, SHOWN));
	const needsAllHref = `${resolve(ROUTES.matches)}${matchesQuery(['needs-you'])}`;
</script>

<h1 class="page-title">{greeting}</h1>

<!-- What needs the player, the ratings, then the record. Each block brings its own space above. -->
<CodeGate>
	{#snippet children(you)}
		<!-- Home waits, behind one loading line, until the matches and the Needs you check have
		     settled, then shows Needs you (when something needs the player), the ratings and the record
		     together, so nothing jumps. A page-wide history error stands first. -->
		{#if status === 'loading'}
			<LoadingState label="Loading your matches…" variant="list" rows={2} class="mt-12" />
		{:else}
			{#if status === 'error'}
				<div class="mt-12">
					<LoadError
						kind={offline ? 'network' : view.errorKind}
						onretry={() => {
							retryingNeeds = false;
							void view.load(you);
							void needsYou.load();
						}}
					/>
				</div>
			{:else if view.count > 0 && (needsFailed || needs.length > 0)}
				<Section title="Needs you">
					{#if needsFailed}
						<div data-testid="needs-error">
							<Alert variant={needsYou.offline ? 'default' : 'destructive'}>
								{#if needsYou.offline}
									<WifiOffIcon aria-hidden="true" />
								{:else}
									<CircleAlertIcon aria-hidden="true" />
								{/if}
								<AlertTitle>We couldn't check what needs you.</AlertTitle>
								<AlertDescription>Try again to see what needs you.</AlertDescription>
								<AlertAction>
									<Button
										variant="outline"
										size="sm"
										onclick={() => {
											retryingNeeds = true;
											void needsYou.load();
										}}
									>
										Try again
									</Button>
								</AlertAction>
							</Alert>
						</div>
					{:else}
						<MatchList matches={needsShown} {you} label="Needs you" underTitle inSection />
						{#if needs.length > SHOWN}
							<div class="mt-4">
								<Button
									variant="link"
									href={needsAllHref}
									class="-ml-1"
									data-testid="see-all-needs"
								>
									See all {needs.length} in Matches
									<ArrowRightIcon aria-hidden="true" />
								</Button>
							</div>
						{/if}
					{/if}
				</Section>
			{/if}

			<RatingsCard
				details
				compact
				breakdown={false}
				ratings={ratings.ratings}
				loading={ratings.loading}
				failed={ratings.failed}
			/>

			<RecordStrip view={stats} breakdown={false} />

			{#if status === 'ready' && view.count === 0}
				<EmptyMatches onHome class="mt-12" />
			{/if}
		{/if}
	{/snippet}
</CodeGate>
