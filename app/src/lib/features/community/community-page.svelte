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
	import MatchChartsSection from './match-charts.svelte';
	import PredictionResultsSection from './prediction-results.svelte';
	import RatingSpreadSection from './rating-spread.svelte';
	import type { MatchChart, OwnRatings, PredictionResults, RatingSpread } from './types.js';

	/**
	 * The Community page (frontend#794): charts about OPEN as a whole. See `index.ts` for how to add
	 * one. The format switcher changes the rating spread, and the trail goes back to your own Insights
	 * on the same pick. The other stats say themselves which format they cover.
	 */
	let {
		pick,
		fetchSpreads,
		fetchOwnRatings,
		fetchPredictions,
		fetchCharts,
		readCode = ownPlayerCode
	}: {
		/** Singles or Doubles, which the route keeps in the address. */
		pick: FormatPick;
		/** Seams for tests. */
		fetchSpreads?: () => Promise<RatingSpread[]>;
		fetchOwnRatings?: (code: string) => Promise<OwnRatings>;
		fetchPredictions?: () => Promise<PredictionResults>;
		fetchCharts?: () => Promise<MatchChart[]>;
		readCode?: (known: string | null) => Promise<string | null>;
	} = $props();

	// The player's own code: null for an account with no player, undefined until it is known, and
	// `failed` when it could not be read. It only reads, so this page never creates a player. A code
	// once known stays: a sign out makes the layout forget the code while this page still shows, and
	// the player's code is never read then.
	let code = $state<string | null | undefined>(myCode.code ?? undefined);
	let failed = $state(false);
	const leaving = () => session.signOutPending || session.deleting;

	// One read for the trail and for the player's place in the spread. A failed one is dropped, so
	// the next call asks again.
	let reading: Promise<string | null> | null = null;
	async function readOnce(): Promise<string | null> {
		try {
			const found = await readCode(null);
			// The app may have found the code out first.
			if (code === undefined) code = found;
		} catch (error) {
			if (code === undefined) throw error;
		} finally {
			reading = null;
		}
		return code;
	}
	async function readOwnCode(): Promise<string | null> {
		if (code !== undefined) return code;
		if (leaving()) throw new Error('The player is leaving.');
		return (reading ??= readOnce());
	}

	$effect(() => {
		const known = myCode.code;
		if (known !== null) {
			code = known;
			return;
		}
		untrack(() => {
			if (code !== undefined || leaving()) return;
			readOwnCode().catch(() => (failed = true));
		});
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

<!-- One line per stat. -->
<RatingSpreadSection
	format={pick.group}
	readCode={readOwnCode}
	fetch={fetchSpreads}
	readRatings={fetchOwnRatings}
/>
<PredictionResultsSection fetch={fetchPredictions} />
<MatchChartsSection fetch={fetchCharts} />
