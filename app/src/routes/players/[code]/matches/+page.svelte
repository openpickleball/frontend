<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { ROUTES } from '#lib/domain/index.js';
	import CircleAlertIcon from '@lucide/svelte/icons/circle-alert';
	import { Alert, AlertAction, AlertDescription, AlertTitle } from '#lib/ui/alert/index.js';
	import { Button } from '#lib/ui/button/index.js';
	import { Trail } from '#lib/ui/breadcrumb/index.js';
	import { LoadingState } from '#lib/ui/loading-state/index.js';
	import { HistoryView } from '#lib/features/matches/index.js';
	import { PlayerProfile, pageOwner, playerTrail } from '#lib/features/players/index.js';
	import type { PageProps } from './$types';

	let { params, data }: PageProps = $props();
	const code = $derived(params.code);

	// Whose page it is. It never creates a player.
	const owner = pageOwner({ code: () => code, asked: () => data.preview });

	// Only your own list is built here (plans/player-matches/, step 1). Another player's, and your
	// own as others see it (`?preview=1`), go to that player's profile, which has their matches.
	// A failed read says nothing about whose page it is, so it never sends anyone away.
	const away = $derived(owner.status === 'ready' && !owner.yours);
	$effect(() => {
		if (!away) return;
		const target = `${resolve(ROUTES.player, { code })}${data.preview ? '?preview=1' : ''}`;
		// eslint-disable-next-line svelte/no-navigation-without-resolve -- resolved above
		void goto(target, { replaceState: true });
	});
</script>

<svelte:head>
	{#if !owner.yours}
		<title>Matches · OPEN Pickleball</title>
	{/if}
</svelte:head>

{#if owner.yours}
	<PlayerProfile {code} detail pageName="Matches" loadingDelay={250} {owner}>
		{#snippet trail(profile)}
			<Trail
				items={playerTrail({
					own: true,
					code,
					name: profile?.displayName ?? null,
					steps: [{ label: 'Matches' }]
				})}
			/>
		{/snippet}
		<HistoryView page={data.page} states={data.states} format={data.format} bare />
	</PlayerProfile>
{:else}
	<h1 class="page-title">Matches</h1>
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
		<LoadingState label="Loading matches…" variant="page" />
	{/if}
{/if}
