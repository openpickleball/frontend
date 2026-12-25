<script lang="ts">
	import type { Snippet } from 'svelte';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { ROUTES } from '#lib/domain/index.js';
	import { AccountError } from '#lib/features/matches/index.js';
	import {
		PlayerDetail,
		PlayerProfile,
		playerTrail,
		type PageOwner
	} from '#lib/features/players/index.js';
	import { Trail } from '#lib/ui/breadcrumb/index.js';
	import { LoadingState } from '#lib/ui/loading-state/index.js';

	/**
	 * The frame of the season, month and event recap pages: the trail, the player's header, and what
	 * shows while the app finds out whose page it is. The backend answers only about you. Another
	 * player's page, and your own as others see it (`?preview=1`), go to that player's Insights. A
	 * failed read says nothing about whose page it is, so it never sends anyone away.
	 */
	let {
		code,
		owner,
		pageName,
		format,
		children
	}: {
		/** The player's code in the address. */
		code: string;
		owner: PageOwner;
		pageName: string;
		/** The format in the address, such as `?format=singles`, kept for the way back to Insights. */
		format: string;
		/** The recap, drawn only on your own page. */
		children: Snippet;
	} = $props();

	const insights = $derived(`${resolve(ROUTES.playerInsights, { code })}${owner.query(format)}`);
	const away = $derived(owner.status === 'ready' && !owner.yours);
	$effect(() => {
		// eslint-disable-next-line svelte/no-navigation-without-resolve -- resolved above
		if (away) void goto(insights, { replaceState: true });
	});
</script>

<svelte:head>
	{#if !owner.yours}
		<title>{pageName} · OPEN Pickleball</title>
	{/if}
</svelte:head>

{#if owner.yours && owner.viewer}
	<PlayerProfile {code} detail={PlayerDetail} {pageName} loadingDelay={250} {owner}>
		{#snippet trail(profile)}
			<Trail
				items={playerTrail({
					own: true,
					code,
					name: profile?.displayName ?? null,
					steps: [{ label: 'Insights', href: insights }, { label: pageName }]
				})}
			/>
		{/snippet}
		{@render children()}
	</PlayerProfile>
{:else}
	<h1 class="page-title">{pageName}</h1>
	{#if owner.status === 'failed'}
		<AccountError
			kind={owner.errorKind}
			code={owner.errorCode}
			onretry={() => void owner.retry()}
		/>
	{:else}
		<LoadingState label="Loading this page…" variant="page" />
	{/if}
{/if}
