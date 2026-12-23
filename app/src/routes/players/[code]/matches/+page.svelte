<script lang="ts">
	import { untrack } from 'svelte';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { ROUTES } from '#lib/domain/index.js';
	import { session } from '#lib/features/auth/index.js';
	import { LoadingState } from '#lib/ui/loading-state/index.js';
	import { AccountError, OwnMatches } from '#lib/features/matches/index.js';
	import { myCode, pageOwner } from '#lib/features/players/index.js';
	import type { PageProps } from './$types';

	let { params, data }: PageProps = $props();
	const code = $derived(params.code);

	// Whose page it is. It never creates a player.
	const owner = pageOwner({ code: () => code, asked: () => data.preview });

	// Your list needs your code too, for the match cache. The nav's read of it is the one `owner`
	// joins, so both are there at once. Neither is read again during a sign out, which clears it.
	const settled = $derived(myCode.status !== 'idle' && myCode.status !== 'loading');
	const open = $derived(owner.yours && settled);
	$effect(() => {
		if (session.signOutPending || !owner.yours || myCode.status !== 'idle') return;
		untrack(() => void myCode.load());
	});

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
	{#if !open}
		<title>Matches · OPEN Pickleball</title>
	{/if}
</svelte:head>

{#if open}
	<OwnMatches {code} {owner} page={data.page} states={data.states} format={data.format} />
{:else}
	<h1 class="page-title">Matches</h1>
	{#if owner.status === 'failed'}
		<AccountError
			kind={owner.errorKind}
			code={owner.errorCode}
			onretry={() => void owner.retry()}
		/>
	{:else}
		<LoadingState label="Loading matches…" variant="page" />
	{/if}
{/if}
