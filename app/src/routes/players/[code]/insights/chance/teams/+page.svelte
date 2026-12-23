<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { ROUTES, parsePlayerCode } from '#lib/domain/index.js';
	import {
		EVEN_FORMAT_HINT,
		EVEN_NAME,
		EvenTeams,
		PAGE_NAME
	} from '#lib/features/match-chance/index.js';
	import { AccountError } from '#lib/features/matches/index.js';
	import {
		FormatPick,
		PlayerDetail,
		PlayerProfile,
		pageOwner,
		playerTrail
	} from '#lib/features/players/index.js';
	import { Trail } from '#lib/ui/breadcrumb/index.js';
	import { LoadingState } from '#lib/ui/loading-state/index.js';
	import type { PageProps } from './$types';

	let { params, data }: PageProps = $props();
	const code = $derived(params.code);

	// Whose page it is. It never creates a player.
	const owner = pageOwner({ code: () => code, asked: () => data.preview });
	// Even teams are for doubles: the switcher shows Doubles with Singles off, as on Partners.
	const pick = new FormatPick({ format: 'doubles' });
	const insights = $derived(`${resolve(ROUTES.playerInsights, { code })}${owner.query('')}`);

	// The backend answers only about a match you play in, so another player's page, and your own as
	// others see it, go to that player's Insights, as Check your chance does.
	const away = $derived(owner.status === 'ready' && !owner.yours);
	$effect(() => {
		// eslint-disable-next-line svelte/no-navigation-without-resolve -- resolved above
		if (away) void goto(insights, { replaceState: true });
	});

	const own = $derived(owner.yours && owner.viewer ? parsePlayerCode(owner.viewer) : null);
</script>

<svelte:head>
	{#if !owner.yours}
		<title>{EVEN_NAME} · OPEN Pickleball</title>
	{/if}
</svelte:head>

{#if own?.ok}
	<PlayerProfile
		{code}
		{pick}
		fixedPick
		fixedHint={EVEN_FORMAT_HINT}
		detail={PlayerDetail}
		pageName={EVEN_NAME}
		loadingDelay={250}
		{owner}
	>
		{#snippet trail(profile)}
			<Trail
				items={playerTrail({
					own: true,
					code,
					name: profile?.displayName ?? null,
					steps: [
						{ label: 'Insights', href: insights },
						{ label: PAGE_NAME, href: resolve(ROUTES.playerInsightsChance, { code }) },
						{ label: EVEN_NAME }
					]
				})}
			/>
		{/snippet}
		{#snippet history(profile)}
			{#key own.value}
				<EvenTeams own={own.value} name={profile.displayName} />
			{/key}
		{/snippet}
	</PlayerProfile>
{:else}
	<h1 class="page-title">{EVEN_NAME}</h1>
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
