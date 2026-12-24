<script lang="ts">
	import { tick } from 'svelte';
	import { Button } from '#lib/ui/button/index.js';
	import { ChartGroup, ChartUnlock } from '#lib/ui/chart/index.js';
	import {
		Item,
		ItemActions,
		ItemContent,
		ItemDescription,
		ItemGroup,
		ItemTitle
	} from '#lib/ui/item/index.js';
	import { LoadingState } from '#lib/ui/loading-state/index.js';
	import { Section } from '#lib/ui/section/index.js';
	import { HOW_YOU_PLAY_NOTE } from './how-you-play.js';
	import type { MilestonesView } from './milestones-view.svelte.js';
	import {
		MILESTONES_INTRO,
		MILESTONES_NOTE,
		MILESTONES_TITLE,
		milestoneCard,
		milestoneName,
		milestonesUnlock,
		nextLine
	} from './milestones.js';
	import { formatPlayedOn } from './ratings.js';
	import ShareCardDialog from './share-card-dialog.svelte';
	import StatsAlert from './stats-alert.svelte';
	import type { Sharer } from './types.js';

	/**
	 * "Milestones" on your own Insights page (frontend#919): the ones you reached, in the order sent
	 * with the date of each, then the closest next one. The first 3 show, and Show all milestones
	 * shows the rest. A row is no link, because the answer doesn't say which match it was. A player
	 * who may share gets a card for each one reached. On a 404 the section is left out, with no word
	 * about why.
	 */
	let {
		view,
		sharer
	}: {
		/** The parent owns it and loads it. */
		view: MilestonesView;
		/** Given only when the player may share. */
		sharer?: Sharer;
	} = $props();

	/** Rows shown before Show all milestones. */
	const FIRST = 3;

	const reached = $derived(view.answer?.reached ?? []);
	const next = $derived(view.answer?.upcoming[0]);
	let all = $state(false);
	const shown = $derived(all ? reached : reached.slice(0, FIRST));
	const rowId = $props.id();

	let root = $state<HTMLElement | null>(null);

	// Try again is gone while the milestones load again, so put focus on the section once they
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
	<Section bind:ref={root} title={MILESTONES_TITLE} tabindex={-1} class="outline-none">
		{#if view.status === 'error'}
			<StatsAlert
				kind={view.errorKind}
				failed="Your milestones didn't load."
				offline="Your milestones need a connection."
				onretry={retry}
			/>
		{:else if !view.answer}
			<LoadingState label="Loading your milestones…" />
		{:else if view.answer.state !== 'ready'}
			<ChartUnlock {...milestonesUnlock(view.answer)} />
		{:else}
			<div class="grid min-w-0 grid-cols-1 gap-8">
				<p class="max-w-md text-muted">{MILESTONES_INTRO}</p>
				<ChartGroup title="Latest" state="full">
					{#if reached.length === 0}
						<p class="text-muted">None yet.</p>
					{:else}
						<ItemGroup>
							{#each shown as milestone, index (`${milestone.kind} ${milestone.target}`)}
								<li>
									<!-- gap-2: beside the button, "opponents" keeps to one line on a phone with large text. -->
									<Item id="{rowId}-{index}" tabindex={-1} class="gap-2">
										<ItemContent>
											<ItemTitle>{milestoneName(milestone)}</ItemTitle>
											<ItemDescription>{formatPlayedOn(milestone.reachedOn)}</ItemDescription>
										</ItemContent>
										{#if sharer}
											<ItemActions>
												<ShareCardDialog
													card={milestoneCard(milestone)}
													name={sharer.name}
													testid="share-milestone"
												/>
											</ItemActions>
										{/if}
									</Item>
								</li>
							{/each}
						</ItemGroup>
						{#if !all && reached.length > FIRST}
							<div>
								<Button variant="outline" size="sm" onclick={showAll}>Show all milestones</Button>
							</div>
						{/if}
					{/if}
				</ChartGroup>
				{#if next}
					<ChartGroup title="Next" state="full">
						<div class="grid gap-1">
							<p class="font-semibold text-secondary">{milestoneName(next)}</p>
							<p class="text-sm text-muted">{nextLine(next)}</p>
						</div>
					</ChartGroup>
				{/if}
				<p class="max-w-md text-sm text-muted">{MILESTONES_NOTE} {HOW_YOU_PLAY_NOTE}</p>
			</div>
		{/if}
	</Section>
{/if}
