<script lang="ts">
	import { tick } from 'svelte';
	import { LoadingState } from '#lib/ui/loading-state/index.js';
	import { Section } from '#lib/ui/section/index.js';
	import type { HeadToHeadView, PartnerStatsView } from './partner-stats.svelte.js';
	import RecordFigures from './record-figures.svelte';
	import StatsAlert from './stats-alert.svelte';

	/**
	 * The signed-in player's record with another player, on that player's profile. "You against
	 * {name}" is a Singles and a Doubles row, as the backend sent them from your side: no Overall
	 * row and no doubles breakdown. "You with {name} as partner" is your item in their partner list,
	 * found by your code, as sent. It shows only once that list has loaded; the Partners section
	 * shows its own loading, failure or nothing. Nothing is added up. Left out on your own profile,
	 * without a player of your own, and on a 404, with no word about why.
	 */
	let {
		view,
		partners,
		name
	}: {
		/** The head-to-head. The parent owns it and loads it. It holds your code. */
		view: HeadToHeadView;
		/**
		 * The profile player's partners. The parent owns it and loads it. Without it, the partner
		 * group is left out.
		 */
		partners?: PartnerStatsView;
		/** The profile player's display name. */
		name: string;
	} = $props();

	const record = $derived(view.record);
	const played = $derived(
		record !== null && (record.singles.matchesPlayed > 0 || record.doubles.matchesPlayed > 0)
	);
	// A lookup of one item the backend sent, not a figure worked out here.
	const together = $derived(
		partners?.status === 'ready' && view.viewer !== null
			? (partners.stats?.partners.find((item) => item.partner.code === view.viewer) ?? null)
			: undefined
	);
	const groupId = $props.id();

	let root = $state<HTMLElement | null>(null);

	// Try again is gone while it loads again, so put focus on the section once it settles. A 404
	// then leaves the section out, so focus goes to the page title. A dropped retry (the page moved
	// on) moves no focus.
	async function retry() {
		if (!(await view.retry())) return;
		await tick();
		(root?.isConnected ? root : document.querySelector<HTMLElement>('h1[tabindex]'))?.focus();
	}
</script>

{#if view.status !== 'idle' && view.status !== 'hidden'}
	<Section
		bind:ref={root}
		title="Head-to-head"
		tabindex={-1}
		class="outline-none"
		data-testid="head-to-head"
	>
		{#if view.status === 'loading'}
			<LoadingState label="Loading the head-to-head…" />
		{:else if view.status === 'error'}
			<StatsAlert
				kind={view.errorKind}
				failed="The head-to-head didn't load."
				offline="The head-to-head needs a connection."
				onretry={retry}
			/>
		{:else if record}
			<div class="grid gap-8">
				<!-- Group labels, not section titles: both read as parts of this section. -->
				<div role="group" aria-labelledby="{groupId}-against">
					<h3 id="{groupId}-against" class="text-base font-semibold text-secondary wrap-anywhere">
						You against {name}
					</h3>
					{#if played}
						<ul class="grid divide-y divide-line">
							<li class="grid gap-2 py-4">
								<span class="font-medium text-secondary">Singles</span>
								<RecordFigures record={record.singles} />
							</li>
							<li class="grid gap-2 py-4">
								<span class="font-medium text-secondary">Doubles</span>
								<RecordFigures record={record.doubles} />
							</li>
						</ul>
					{:else}
						<p class="mt-4 max-w-md text-muted wrap-anywhere">
							You haven't played against {name} yet.
						</p>
					{/if}
				</div>
				{#if together !== undefined}
					<div role="group" aria-labelledby="{groupId}-together">
						<h3
							id="{groupId}-together"
							class="text-base font-semibold text-secondary wrap-anywhere"
						>
							You with {name} as partner
						</h3>
						{#if together}
							<div class="mt-4">
								<RecordFigures record={together} />
							</div>
						{:else}
							<p class="mt-4 max-w-md text-muted wrap-anywhere">
								You haven't partnered with {name} yet.
							</p>
						{/if}
					</div>
				{/if}
			</div>
		{/if}
	</Section>
{/if}
