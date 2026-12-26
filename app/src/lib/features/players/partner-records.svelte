<script lang="ts">
	import { tick } from 'svelte';
	import { Button } from '#lib/ui/button/index.js';
	import { DemonstrationBadge } from '#lib/ui/demonstration-badge/index.js';
	import { LoadingState } from '#lib/ui/loading-state/index.js';
	import {
		BEST_TITLE,
		OTHERS_TITLE,
		PARTNER_RESULTS_NOTE,
		groupPartners,
		partnerNote,
		showsPilotRating
	} from './partner-results.js';
	import type { PartnerStatsView } from './partner-stats.svelte.js';
	import PlayerRow from './player-row.svelte';
	import StatsAlert from './stats-alert.svelte';
	import type { PartnerRecord } from './types.js';

	/**
	 * A player's partners on their profile: a row per partner the backend sent, in its order, with
	 * the name (linked to their profile, or plain for the item of hidden players) and Wins, Losses
	 * and Played, as sent. Nothing is added up. The first 5 show, and Show all partners shows the
	 * rest. On a 404 the section is left out, with no word about why.
	 *
	 * On your own page each row also says how your results together compare with what the ratings
	 * predicted, once the backend sends it. Your best results then come first, and the first 5 are
	 * of the other partners (frontend#800).
	 */
	let {
		view,
		name,
		intro,
		yours = false
	}: {
		/** The partners. The parent owns it and loads it. */
		view: PartnerStatsView;
		/** The profile player's display name, for the list's label. */
		name: string;
		/** A short line under the title, before the list. */
		intro?: string;
		/** The signed-in player's own page, never its preview. */
		yours?: boolean;
	} = $props();

	/** Rows shown before Show all partners. */
	const FIRST = 5;

	const partners = $derived(view.stats?.partners ?? []);
	let all = $state(false);
	const groups = $derived(yours ? groupPartners(partners) : { best: [], others: partners });
	const others = $derived(all ? groups.others : groups.others.slice(0, FIRST));
	const shown = $derived(yours ? [...groups.best, ...others] : []);
	const rowId = $props.id();

	let root = $state<HTMLElement | null>(null);

	// Try again is gone while the partners load again, so put focus on the section once they
	// settle. A 404 then leaves the section out, so focus goes to the page title. A dropped retry
	// (the page moved on) moves no focus.
	async function retry() {
		all = false;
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

{#snippet row(item: PartnerRecord, id: string)}
	<PlayerRow
		{id}
		code={item.partner.code}
		name={item.partner.displayName}
		note={yours ? partnerNote(item) : undefined}
		record={item}
	/>
{/snippet}

{#if view.status !== 'idle' && view.status !== 'hidden'}
	<!-- The label above the name already says what the page is, so there is no section title. -->
	<section
		bind:this={root}
		aria-label="Partners"
		tabindex="-1"
		class="pt-8 outline-none"
		data-testid="partner-records"
	>
		{#if view.status === 'loading'}
			<LoadingState label="Loading partners…" />
		{:else if view.status === 'error'}
			<StatsAlert
				kind={view.errorKind}
				failed="Partners didn't load."
				offline="Partners need a connection."
				onretry={retry}
			/>
		{:else if partners.length === 0}
			<p class="max-w-md text-muted">No counted doubles matches yet.</p>
		{:else}
			{#if intro}
				<p class="mb-4 max-w-md text-muted">{intro}</p>
			{/if}
			{#if showsPilotRating(shown)}
				<div class="mb-4"><DemonstrationBadge yours /></div>
			{/if}
			{#if groups.best.length > 0}
				<!-- h2, since the page has no section title above them, in the group label style. -->
				<h2 id="{rowId}-best" class="mb-4 text-base font-semibold text-secondary">{BEST_TITLE}</h2>
				<ul class="grid" aria-labelledby="{rowId}-best">
					{#each groups.best as item, index (item.partner.code)}
						{@render row(item, `${rowId}-best-${index}`)}
					{/each}
				</ul>
			{/if}
			{#if others.length > 0}
				{#if groups.best.length > 0}
					<h2 id="{rowId}-others" class="mt-8 mb-4 text-base font-semibold text-secondary">
						{OTHERS_TITLE}
					</h2>
				{/if}
				<ul
					class="grid"
					aria-label={groups.best.length > 0 ? undefined : `Partners of ${name}`}
					aria-labelledby={groups.best.length > 0 ? `${rowId}-others` : undefined}
				>
					{#each others as item, index (item.partner.code ?? `hidden-${index}`)}
						{@render row(item, `${rowId}-${index}`)}
					{/each}
				</ul>
			{/if}
			{#if !all && groups.others.length > FIRST}
				<div class="mt-4">
					<Button variant="outline" size="sm" onclick={showAll}>Show all partners</Button>
				</div>
			{/if}
			{#if shown.some((item) => item.versusExpected)}
				<p class="mt-4 max-w-md text-sm text-muted">{PARTNER_RESULTS_NOTE}</p>
			{/if}
		{/if}
	</section>
{/if}
