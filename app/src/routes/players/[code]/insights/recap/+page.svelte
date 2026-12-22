<script lang="ts">
	import { untrack } from 'svelte';
	import CircleAlertIcon from '@lucide/svelte/icons/circle-alert';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { ROUTES } from '#lib/domain/index.js';
	import {
		FormatPick,
		PlayerProfile,
		RECAP_PAGE_NAME,
		SeasonRecap,
		SeasonRecapView,
		canShareCard,
		myCode,
		pageOwner,
		parseRecapYear,
		playerTrail,
		recapQuery,
		recapYears
	} from '#lib/features/players/index.js';
	import { Alert, AlertAction, AlertDescription, AlertTitle } from '#lib/ui/alert/index.js';
	import { Trail } from '#lib/ui/breadcrumb/index.js';
	import { Button } from '#lib/ui/button/index.js';
	import { LoadingState } from '#lib/ui/loading-state/index.js';
	import type { PageProps } from './$types';

	let { params, data }: PageProps = $props();
	const code = $derived(params.code);

	// Whose page it is. It never creates a player.
	const owner = pageOwner({ code: () => code, asked: () => data.preview });
	// The recap counts singles and doubles together, so there is no picker: the format in the address
	// is only kept for the way back to Insights.
	const format = $derived(new FormatPick({ format: data.format }).query);
	const insights = $derived(`${resolve(ROUTES.playerInsights, { code })}${owner.query(format)}`);

	// The backend answers only about you. Another player's page, and your own as others see it
	// (`?preview=1`), go to that player's Insights. A failed read says nothing about whose page it is,
	// so it never sends anyone away.
	const away = $derived(owner.status === 'ready' && !owner.yours);
	$effect(() => {
		// eslint-disable-next-line svelte/no-navigation-without-resolve -- resolved above
		if (away) void goto(insights, { replaceState: true });
	});

	// The year follows the address after any navigation (a reload, Back, Forward). A pick replaces the
	// address with no new history entry, so this only moves the year when a navigation brings another.
	const years = recapYears();
	let year = $state(
		parseRecapYear(
			untrack(() => data.year),
			years
		)
	);
	$effect(() => {
		const wanted = parseRecapYear(data.year, years);
		untrack(() => (year = wanted));
	});
	function pick(picked: number) {
		year = picked;
		const path = resolve(ROUTES.playerInsightsRecap, { code });
		// eslint-disable-next-line svelte/no-navigation-without-resolve -- resolved above, then the query is added
		void goto(`${path}${recapQuery(picked, format)}`, { replace: true, reset: false });
	}

	const view = new SeasonRecapView();
	const own = $derived(owner.yours ? owner.viewer : null);
	$effect(() => {
		const [mine, wanted] = [own, year];
		untrack(() => void view.load(mine, wanted));
		return () => view.cancel();
	});
	// The share cards are offered from 18, like the rating's card on Home. The recap shows at any age.
	const sharer = $derived(
		canShareCard(myCode.birthYear, myCode.birthMonth) ? { name: myCode.displayName } : undefined
	);
</script>

<svelte:head>
	{#if !owner.yours}
		<title>{RECAP_PAGE_NAME} · OPEN Pickleball</title>
	{/if}
</svelte:head>

{#if own}
	<PlayerProfile {code} detail pageName={RECAP_PAGE_NAME} loadingDelay={250} {owner}>
		{#snippet trail(profile)}
			<Trail
				items={playerTrail({
					own: true,
					code,
					name: profile?.displayName ?? null,
					steps: [{ label: 'Insights', href: insights }, { label: RECAP_PAGE_NAME }]
				})}
			/>
		{/snippet}
		<SeasonRecap {view} {years} {year} onyear={pick} {sharer} />
	</PlayerProfile>
{:else}
	<h1 class="page-title">{RECAP_PAGE_NAME}</h1>
	{#if owner.status === 'failed'}
		<Alert variant="destructive" class="mt-8">
			<CircleAlertIcon aria-hidden="true" />
			<AlertTitle>We can't load your account.</AlertTitle>
			<AlertDescription>Check your connection, then try again.</AlertDescription>
			<AlertAction>
				<Button variant="outline" size="sm" onclick={() => owner.retry()}>Try again</Button>
			</AlertAction>
		</Alert>
	{:else}
		<LoadingState label="Loading this page…" variant="page" />
	{/if}
{/if}
