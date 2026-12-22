<script lang="ts">
	import { untrack } from 'svelte';
	import { resolve } from '$app/paths';
	import { ROUTES } from '#lib/domain/index.js';
	import { session } from '#lib/features/auth/index.js';
	import { FormatPick, myCode, ownPlayerCode } from '#lib/features/players/index.js';
	import { Trail, type TrailItem } from '#lib/ui/breadcrumb/index.js';
	import { SectionLink } from '#lib/ui/section/index.js';
	import MatchChartsSection from './match-charts.svelte';
	import PredictionResultsSection from './prediction-results.svelte';
	import type { MatchChart, PredictionResults } from './types.js';

	/**
	 * The Community page (frontend#794): charts about OPEN as a whole. See `index.ts` for how to add
	 * one. The trail goes back to your own Insights with the format pick it came with.
	 */
	let {
		format,
		fetchPredictions,
		fetchCharts,
		readCode = ownPlayerCode
	}: {
		/** The `?format=` in the address. Only the trail uses it. */
		format: string | null;
		/** Seams for tests. */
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
		const { query } = new FormatPick({ format });
		// The old rating history address opens the player's own Insights, so it works with no code.
		const path =
			code === undefined ? resolve('/ratings/history') : resolve(ROUTES.playerInsights, { code });
		return [{ label: 'Insights', href: `${path}${query}` }];
	});
</script>

<Trail
	items={[{ label: 'Home', href: resolve(ROUTES.home) }, ...insights, { label: 'Community' }]}
/>

<div class="grid justify-items-start gap-4 pt-4">
	<h1 tabindex="-1" class="page-title outline-none">Community</h1>
	<p class="max-w-md text-muted">
		Charts about OPEN as a whole, never about one player. Some count matches. None counts OPEN's
		players yet.
	</p>
	<SectionLink href={resolve(ROUTES.communityStats)}>How community stats work</SectionLink>
</div>

<!-- One line per stat. -->
<PredictionResultsSection fetch={fetchPredictions} />
<MatchChartsSection fetch={fetchCharts} />
