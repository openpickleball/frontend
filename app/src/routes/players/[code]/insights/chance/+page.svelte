<script lang="ts">
	import CircleAlertIcon from '@lucide/svelte/icons/circle-alert';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { ROUTES, parsePlayerCode } from '#lib/domain/index.js';
	import { MatchChance, PAGE_NAME } from '#lib/features/match-chance/index.js';
	import { PlayerProfile, pageOwner, playerTrail } from '#lib/features/players/index.js';
	import { Alert, AlertAction, AlertDescription, AlertTitle } from '#lib/ui/alert/index.js';
	import { Trail } from '#lib/ui/breadcrumb/index.js';
	import { Button } from '#lib/ui/button/index.js';
	import { LoadingState } from '#lib/ui/loading-state/index.js';
	import { addressPick } from '../address-pick.svelte.js';
	import type { PageProps } from './$types';

	let { params, data }: PageProps = $props();
	const code = $derived(params.code);

	// Whose page it is. It never creates a player.
	const owner = pageOwner({ code: () => code, asked: () => data.preview });
	const pick = addressPick(
		() => resolve(ROUTES.playerInsightsChance, { code }),
		() => data.format,
		(query) => owner.query(query)
	);
	const insights = $derived(
		`${resolve(ROUTES.playerInsights, { code })}${owner.query(pick.query)}`
	);

	// The backend answers only about a match you play in. Another player's page, and your own as
	// others see it (`?preview=1`), go to that player's Insights. A failed read says nothing about
	// whose page it is, so it never sends anyone away.
	const away = $derived(owner.status === 'ready' && !owner.yours);
	$effect(() => {
		// eslint-disable-next-line svelte/no-navigation-without-resolve -- resolved above
		if (away) void goto(insights, { replaceState: true });
	});

	const own = $derived(owner.yours && owner.viewer ? parsePlayerCode(owner.viewer) : null);
</script>

<svelte:head>
	{#if !owner.yours}
		<title>{PAGE_NAME} · OPEN Pickleball</title>
	{/if}
</svelte:head>

{#if own?.ok}
	<PlayerProfile {code} {pick} detail pageName={PAGE_NAME} loadingDelay={250} {owner}>
		{#snippet trail(profile)}
			<Trail
				items={playerTrail({
					own: true,
					code,
					name: profile?.displayName ?? null,
					steps: [{ label: 'Insights', href: insights }, { label: PAGE_NAME }]
				})}
			/>
		{/snippet}
		{#snippet history(profile)}
			{#key own.value}
				<MatchChance own={own.value} name={profile.displayName} format={pick.group} />
			{/key}
		{/snippet}
	</PlayerProfile>
{:else}
	<h1 class="page-title">{PAGE_NAME}</h1>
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
