<script lang="ts">
	import { tick } from 'svelte';
	import { resolve } from '$app/paths';
	import { ROUTES } from '#lib/domain/index.js';
	import { Button } from '#lib/ui/button/index.js';
	import { LoadingState } from '#lib/ui/loading-state/index.js';
	import { Section } from '#lib/ui/section/index.js';
	import type { PartnerStatsView } from './partner-stats.svelte.js';
	import RecordFigures from './record-figures.svelte';
	import StatsAlert from './stats-alert.svelte';

	/**
	 * A player's partners on their profile: a row per partner the backend sent, in its order, with
	 * the name (linked to their profile, or plain for the "Private player" item) and Wins, Losses
	 * and Played, as sent. Nothing is added up. The first 5 show, and Show all partners shows the
	 * rest. On a 404 the section is left out, with no word about why.
	 */
	let {
		view,
		name,
		intro
	}: {
		/** The partners. The parent owns it and loads it. */
		view: PartnerStatsView;
		/** The profile player's display name, for the list's label. */
		name: string;
		/** A short line under the title, before the list. */
		intro?: string;
	} = $props();

	/** Rows shown before Show all partners. */
	const FIRST = 5;

	const partners = $derived(view.stats?.partners ?? []);
	let all = $state(false);
	const shown = $derived(all ? partners : partners.slice(0, FIRST));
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

{#if view.status !== 'idle' && view.status !== 'hidden'}
	<Section
		bind:ref={root}
		title="Partners"
		tabindex={-1}
		class="outline-none"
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
			<ul class="grid divide-y divide-line" aria-label="Partners of {name}">
				{#each shown as item, index (item.partner.code ?? `private-${index}`)}
					<li
						id="{rowId}-{index}"
						tabindex="-1"
						class="grid gap-2 py-4 outline-none focus-visible:focus-ring"
					>
						{#if item.partner.code}
							<Button
								href={resolve(ROUTES.player, { code: item.partner.code })}
								variant="link"
								size="inline"
								class="justify-self-start font-medium wrap-anywhere"
							>
								{item.partner.displayName}
							</Button>
						{:else}
							<span class="font-medium text-secondary wrap-anywhere">
								{item.partner.displayName}
							</span>
						{/if}
						<RecordFigures record={item} />
					</li>
				{/each}
			</ul>
			{#if !all && partners.length > FIRST}
				<div class="mt-4">
					<Button variant="outline" size="sm" onclick={showAll}>Show all partners</Button>
				</div>
			{/if}
		{/if}
	</Section>
{/if}
