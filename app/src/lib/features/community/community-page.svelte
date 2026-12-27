<script lang="ts">
	import { untrack } from 'svelte';
	import { resolve } from '$app/paths';
	import { ROUTES } from '#lib/domain/index.js';
	import { session } from '#lib/features/auth/index.js';
	import {
		FormatPicker,
		myCode,
		ownPlayerCode,
		type FormatPick
	} from '#lib/features/players/index.js';
	import { Trail, type TrailItem } from '#lib/ui/breadcrumb/index.js';
	import { SectionLink } from '#lib/ui/section/index.js';
	import LivePredictionsSection from './live-predictions.svelte';
	import MatchChartsSection from './match-charts.svelte';
	import PredictionResultsSection from './prediction-results.svelte';
	import RatingGroupsSection from './rating-groups.svelte';
	import RatingSpreadSection from './rating-spread.svelte';
	import type {
		LivePredictions,
		MatchChart,
		OwnRatings,
		PredictionResults,
		RatingGroups,
		RatingSpread
	} from './types.js';

	/**
	 * The Community page (frontend#794): charts about OPEN as a whole. See `index.ts` for how to add
	 * one. The format switcher changes the charts of ratings, and the trail goes back to your own
	 * Insights on the same pick. The other stats say themselves which format they cover.
	 */
	let {
		pick,
		fetchSpreads,
		fetchOwnCode,
		fetchOwnRatings,
		fetchGroups,
		fetchPredictions,
		fetchLive,
		fetchCharts,
		readCode = ownPlayerCode
	}: {
		/** Singles or Doubles, which the route keeps in the address. */
		pick: FormatPick;
		/** Seams for tests. */
		fetchSpreads?: () => Promise<RatingSpread[]>;
		fetchOwnCode?: () => Promise<string | null>;
		fetchOwnRatings?: (code: string) => Promise<OwnRatings>;
		fetchGroups?: () => Promise<RatingGroups[]>;
		fetchPredictions?: () => Promise<PredictionResults>;
		fetchLive?: () => Promise<LivePredictions>;
		fetchCharts?: () => Promise<MatchChart[]>;
		readCode?: (known: string | null) => Promise<string | null>;
	} = $props();

	// The player's own code: null for an account with no player, undefined until it is known, and
	// `failed` when it could not be read. It only reads, so this page never creates a player. A code
	// once known stays: a sign out makes the layout forget the code while this page still shows, and
	// the player's code is never read then.
	let code = $state<string | null | undefined>(myCode.code ?? undefined);
	let failed = $state(false);
	$effect(() => {
		const known = myCode.code;
		if (known !== null) {
			code = known;
			return;
		}
		if (untrack(() => code !== undefined || session.signOutPending)) return;
		let current = true;
		readCode(null).then(
			(found) => {
				if (current) code = found;
			},
			() => {
				if (current) failed = true;
			}
		);
		return () => {
			current = false;
		};
	});

	const insights = $derived.by((): TrailItem[] => {
		if (code === null) return [];
		if (code === undefined && !failed) return [{ label: '', loading: true }];
		// The old rating history address opens the player's own Insights, so it works with no code.
		const path =
			code === undefined ? resolve('/ratings/history') : resolve(ROUTES.playerInsights, { code });
		return [{ label: 'Insights', href: `${path}${pick.query}` }];
	});
</script>

<Trail
	items={[{ label: 'Home', href: resolve(ROUTES.home) }, ...insights, { label: 'Community' }]}
/>

<div class="grid justify-items-start gap-4 pt-4">
	<h1 tabindex="-1" class="page-title outline-none">Community</h1>
	<p class="max-w-md text-muted">
		Charts about OPEN as a whole. No chart names a player. Some count OPEN's players, and some count
		matches.
	</p>
	<SectionLink href={resolve(ROUTES.communityStats)}>How community stats work</SectionLink>
</div>
<FormatPicker {pick} />

<!-- One line per stat. A stat that is loading holds about a chart's height, so the ones under it
	don't jump far when it comes (frontend#866). -->
<div class="*:has-data-[slot=loading-state]:min-h-96">
	<RatingSpreadSection
		format={pick.group}
		fetch={fetchSpreads}
		readCode={fetchOwnCode}
		readRatings={fetchOwnRatings}
	/>
	<RatingGroupsSection format={pick.group} fetch={fetchGroups} />
	<PredictionResultsSection fetch={fetchPredictions} />
	<LivePredictionsSection fetch={fetchLive} />
	<MatchChartsSection fetch={fetchCharts} />
</div>
