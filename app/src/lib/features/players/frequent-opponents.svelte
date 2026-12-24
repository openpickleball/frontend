<script lang="ts">
	import { tick } from 'svelte';
	import { resolve } from '$app/paths';
	import { ROUTES, type MatchFormat } from '#lib/domain/index.js';
	import { Button } from '#lib/ui/button/index.js';
	import { ChartUnlock } from '#lib/ui/chart/index.js';
	import { LoadingState } from '#lib/ui/loading-state/index.js';
	import { Section } from '#lib/ui/section/index.js';
	import {
		OPPONENTS_TITLE,
		compareQuery,
		opponentNote,
		opponentsIntro,
		opponentsUnlock
	} from './frequent-opponents.js';
	import type { FrequentOpponentsView } from './frequent-opponents.svelte.js';
	import { HOW_YOU_PLAY_NOTE } from './how-you-play.js';
	import PlayerRow from './player-row.svelte';
	import StatsAlert from './stats-alert.svelte';

	/**
	 * "Opponents you meet most" on your own Insights page (frontend#917): a row per opponent the
	 * backend sent, in its order, each a link to Compare, with Played, Won and Lost as sent. The
	 * merged item of hidden players has no link. The first 5 show, and Show all opponents shows the
	 * rest. On a 404 the section is left out, with no word about why.
	 */
	let {
		view,
		format
	}: {
		/** The parent owns it and loads it. */
		view: FrequentOpponentsView;
		/** The page's pick. It decides only which format a link opens. */
		format: MatchFormat;
	} = $props();

	/** Rows shown before Show all opponents. */
	const FIRST = 5;

	const opponents = $derived(view.answer?.opponents ?? []);
	let all = $state(false);
	const shown = $derived(all ? opponents : opponents.slice(0, FIRST));
	const rowId = $props.id();

	let root = $state<HTMLElement | null>(null);

	// Try again is gone while the opponents load again, so put focus on the section once they
	// settle. A 404 then leaves the section out, so focus goes to the page title. A dropped retry
	// (the page moved on) moves no focus.
	async function retry() {
		if (!(await view.retry())) return;
		await tick();
		(root?.isConnected ? root : document.querySelector<HTMLElement>('h1[tabindex]'))?.focus();
	}

	// Focus moves to the first row Show all added, so a keyboard or screen reader player reads on
	// from there.
	async function showAll() {
		all = true;
		await tick();
		document.getElementById(`${rowId}-${FIRST}`)?.focus();
	}
</script>

{#if view.status !== 'idle' && view.status !== 'hidden'}
	<Section bind:ref={root} title={OPPONENTS_TITLE} tabindex={-1} class="outline-none">
		{#if view.status === 'error'}
			<StatsAlert
				kind={view.errorKind}
				failed="Your opponents didn't load."
				offline="Your opponents need a connection."
				onretry={retry}
			/>
		{:else if !view.answer}
			<LoadingState label="Loading your opponents…" />
		{:else if opponents.length === 0}
			<ChartUnlock {...opponentsUnlock(view.answer)} />
		{:else}
			<p class="max-w-md text-muted">{opponentsIntro(opponents)}</p>
			<ul class="mt-4 grid">
				{#each shown as item, index (item.opponent.code ?? 'hidden')}
					<PlayerRow
						id="{rowId}-{index}"
						code={item.opponent.code}
						name={item.opponent.displayName}
						href={item.opponent.code === null
							? undefined
							: `${resolve(ROUTES.playerCompare, { code: item.opponent.code })}${compareQuery(item, format)}`}
						note={opponentNote(item)}
						record={item.overall}
					/>
				{/each}
			</ul>
			{#if !all && opponents.length > FIRST}
				<div class="mt-4">
					<Button variant="outline" size="sm" onclick={showAll}>Show all opponents</Button>
				</div>
			{/if}
			<p class="mt-4 max-w-md text-sm text-muted">{HOW_YOU_PLAY_NOTE}</p>
		{/if}
	</Section>
{/if}
