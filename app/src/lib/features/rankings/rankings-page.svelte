<script lang="ts">
	import { untrack } from 'svelte';
	import { resolve } from '$app/paths';
	import InfoIcon from '@lucide/svelte/icons/info';
	import { ROUTES } from '#lib/domain/index.js';
	import {
		FORMAT_LABELS,
		FormatPick,
		FormatPicker,
		OwnCodeGate,
		ProfileStore,
		formatRating,
		formatReliability,
		myCode
	} from '#lib/features/players/index.js';
	import { Alert, AlertDescription, AlertTitle } from '#lib/ui/alert/index.js';
	import { Badge } from '#lib/ui/badge/index.js';
	import { Button } from '#lib/ui/button/index.js';
	import { Item, ItemContent, ItemGroup, ItemTitle } from '#lib/ui/item/index.js';
	import { LoadingState } from '#lib/ui/loading-state/index.js';
	import { NativeSelect, NativeSelectOption } from '#lib/ui/native-select/index.js';
	import { Section } from '#lib/ui/section/index.js';
	import { Segmented } from '#lib/ui/segmented/index.js';
	import { areaChoices, areaFor, type AreaValue } from './area.js';
	import { DEPTH, formatAsOf } from './rankings.js';
	import { RankingsView } from './rankings-view.svelte.js';

	let {
		view = new RankingsView(),
		profile = new ProfileStore()
	}: {
		/** The ranking shown. For tests: the page reads the real one. */
		view?: RankingsView;
		/** The player's own place, for the Area control. For tests, as `view`. */
		profile?: ProfileStore;
	} = $props();

	const uid = $props.id();
	const pick = new FormatPick({ division: () => myCode.division });
	let area = $state<AreaValue>('everywhere');

	const place = $derived({
		region: profile.profile?.region ?? '',
		city: profile.profile?.city ?? ''
	});
	const choices = $derived(areaChoices(place.region, place.city));
	// The control is left out with no region, and `area` falls back to Everywhere.
	const chosen = $derived(choices.kind === 'none' ? 'everywhere' : area);

	$effect(() => {
		if (myCode.code === null) return;
		untrack(() => void profile.load());
	});

	$effect(() => {
		if (myCode.code === null) return;
		const format = pick.format;
		const next = areaFor(chosen, place.region, place.city);
		untrack(() => void view.show(format, next));
		return () => view.cancel();
	});

	const asOf = $derived(view.asOf ? formatAsOf(view.asOf) : null);
	const title = $derived(FORMAT_LABELS[pick.format]);
</script>

{#snippet badge()}
	<Badge variant="outline">Demonstration</Badge>
{/snippet}

<div class="pt-4">
	<h1 tabindex="-1" class="page-title outline-none">Rankings</h1>
	<p class="mt-4 max-w-md text-muted">
		Players with an established rating in one format, best first.
	</p>
</div>

<OwnCodeGate
	fallbackClass="mt-8"
	loading="Loading rankings…"
	signedOut="Sign in to see rankings."
	errorText="We can't reach the server, so we can't load the rankings. Check your connection and try again."
>
	<Alert class="mt-8 max-w-md" data-testid="demonstration-notice">
		<InfoIcon aria-hidden="true" />
		<AlertTitle>Demonstration rankings</AlertTitle>
		<AlertDescription>
			These rankings use demonstration numbers while the rating method is being built.
		</AlertDescription>
	</Alert>

	<FormatPicker {pick} />
	{#if choices.kind === 'segmented'}
		<div class="mt-4 grid justify-items-start" data-testid="area-picker">
			<Segmented name="{uid}-area" label="Area" options={choices.options} bind:value={area} />
		</div>
	{:else if choices.kind === 'select'}
		<div class="mt-4 grid max-w-md gap-1" data-testid="area-picker">
			<label for="{uid}-area" class="label">Area</label>
			<NativeSelect id="{uid}-area" bind:value={area}>
				{#each choices.options as option (option.value)}
					<NativeSelectOption value={option.value}>{option.label}</NativeSelectOption>
				{/each}
			</NativeSelect>
		</div>
	{/if}

	<Section {title} aside={badge} aria-busy={view.status === 'loading'}>
		{#if view.status === 'loading' || view.status === 'idle'}
			<LoadingState label="Loading the ranking…" />
		{:else if view.status === 'throttled'}
			<p class="max-w-md text-muted">
				You have looked at the rankings a lot. Try again in a minute.
			</p>
		{:else if view.status === 'error'}
			<p class="max-w-md text-muted">
				We can't load the rankings right now. Check your connection and try again.
			</p>
			<div class="mt-4">
				<Button
					variant="outline"
					onclick={() => void view.show(pick.format, areaFor(chosen, place.region, place.city))}
				>
					Try again
				</Button>
			</div>
		{:else if view.areaTooSmall}
			<p class="max-w-md text-muted">
				Too few players in this area to list anyone. An area needs at least 5 players.
			</p>
		{:else if view.entries.length === 0}
			<p class="max-w-md text-muted">Nobody is ranked in this format yet.</p>
		{:else}
			{#if asOf}
				<p class="max-w-md text-sm text-muted">Ratings as of {asOf}.</p>
			{/if}
			<ItemGroup class="mt-4" data-testid="ranking">
				{#each view.entries as entry (entry.code)}
					<li>
						<Item>
							{#snippet child({ props })}
								<a href={resolve(ROUTES.player, { code: entry.code })} {...props}>
									<span class="w-8 shrink-0 text-lg font-semibold text-secondary tabular-nums">
										{entry.rank}
									</span>
									<ItemContent>
										<ItemTitle class="wrap-anywhere">{entry.name}</ItemTitle>
										<p class="text-sm text-muted">
											Reliability: {formatReliability(entry.reliability)}{entry.provisional
												? ' · May still change'
												: ''}
										</p>
									</ItemContent>
									<span class="text-lg font-semibold text-secondary tabular-nums">
										{formatRating(entry.rating)}
									</span>
								</a>
							{/snippet}
						</Item>
					</li>
				{/each}
			</ItemGroup>
			{#if view.moreFailed}
				<p class="mt-4 max-w-md text-muted">
					We can't load more right now. Check your connection and try again.
				</p>
			{/if}
			{#if !view.hasMore && view.entries.length >= DEPTH}
				<p class="mt-4 max-w-md text-sm text-muted">The list stops at {DEPTH} players.</p>
			{/if}
			{#if view.hasMore}
				<div class="mt-4">
					<Button variant="outline" disabled={view.loadingMore} onclick={() => void view.more()}>
						Show more
					</Button>
				</div>
			{/if}
		{/if}
	</Section>

	<Section title="About rankings">
		<p class="max-w-md text-muted">
			Only players with an established rating are listed, and an area needs at least 5 players.
			Equal ratings share a rank. Players aged 13 to 17 are never listed.
		</p>
		<p class="mt-4 max-w-md text-muted">
			Want out? You can leave rankings in
			<a href={resolve(ROUTES.profilePrivacy)} class="underline">Privacy settings</a>. It doesn't
			change your rating or hide your matches.
		</p>
	</Section>
</OwnCodeGate>
