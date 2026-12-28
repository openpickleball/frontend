<script lang="ts" module>
	import type { CityInput } from '#lib/domain/index.js';
	import type { KeptPlayers } from './place-players.svelte.js';

	/** The page as the player left it, for Back and Forward. In memory only (`keepList`). */
	type KeptPlace = {
		/** Null while City still waited for the player's own place: it is read again. */
		place: CityInput | null;
		lookIn: LookIn;
		name: string;
		players: KeptPlayers | null;
	};
	type LookIn = 'city' | 'region';
</script>

<script lang="ts">
	import CircleAlertIcon from '@lucide/svelte/icons/circle-alert';
	import { onDestroy, tick, untrack } from 'svelte';
	import { snapshot } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { navigating } from '$app/state';
	import { ROUTES } from '#lib/domain/index.js';
	import { LocationField } from '#lib/features/auth/index.js';
	import type { PlaceSearch } from '#lib/features/places/index.js';
	import {
		FORMAT_LABELS,
		PlayerRow,
		keepList,
		listStamp,
		myCode,
		newListKey,
		ownPlace,
		placeInput,
		recallList,
		type OwnPlace
	} from '#lib/features/players/index.js';
	import { Alert, AlertDescription, AlertTitle } from '#lib/ui/alert/index.js';
	import { Button } from '#lib/ui/button/index.js';
	import { DemonstrationBadge } from '#lib/ui/demonstration-badge/index.js';
	import { Field, FieldError, FieldLabel, fieldA11y } from '#lib/ui/field/index.js';
	import { Input } from '#lib/ui/input/index.js';
	import { ItemGroup } from '#lib/ui/item/index.js';
	import { NativeSelect, NativeSelectOption } from '#lib/ui/native-select/index.js';
	import { Section } from '#lib/ui/section/index.js';
	import { PlacePlayers } from './place-players.svelte.js';
	import { checkCity, checkName, countText, noneFound, resultsTitle } from './place-text.js';
	import type { PlaceSearchFn } from './search.js';

	/**
	 * The search by place on Players (frontend#1000): the players of a city or a whole region, with
	 * or without a name. It asks only when Search or Show more is pressed, because an account has 100
	 * of these searches a day. The place and the name stay out of the address, the browser's storage
	 * and every log. The backend decides who is listed.
	 */
	let {
		name = $bindable(''),
		ready = $bindable(false),
		search,
		readPlace = () =>
			ownPlace(myCode.status === 'ready' ? { region: myCode.region, city: myCode.city } : null),
		places
	}: {
		/** The name typed. The page carries it to the other search and back. */
		name?: string;
		/** The form is on the page, with the rows it brought back. The page reports it. */
		ready?: boolean;
		/** The search. Tests pass a stand-in. */
		search?: PlaceSearchFn;
		/** The player's own region and city. Tests pass a stand-in. */
		readPlace?: () => Promise<OwnPlace>;
		/** The city suggestions. Tests pass one with a stand-in search. */
		places?: PlaceSearch;
	} = $props();

	const uid = $props.id();
	const CITY_ID = 'place-city';
	const NAME_ID = 'place-name';
	const NO_PLACE: CityInput = { text: '', chosen: null };

	const players = new PlacePlayers(untrack(() => search));
	onDestroy(() => {
		players.cancel();
		ready = false;
	});

	let place = $state.raw<CityInput>(NO_PLACE);
	let lookIn = $state<LookIn>('city');
	let cityError = $state('');
	let nameError = $state('');
	let section = $state<HTMLElement | null>(null);

	/** The picked place, when it has both a city and a region to choose between. */
	const both = $derived(place.chosen?.city && place.chosen.region ? place.chosen : null);
	const nameA11y = $derived(fieldA11y({ id: NAME_ID, error: nameError }));

	// Back and Forward show the page as the player left it. The history entry keeps only a key, as
	// the rankings' does (`kept-lists.ts`), and with nothing under it the page opens as on a visit.
	// Each form is for one history entry: the page makes a new one on Back and Forward.
	let key = newListKey();
	/** Whom the page is for: what it shows is kept for this account only. */
	let readFor: string | null = null;
	let opened = $state(false);
	snapshot<string | null>({
		id: 'players-by-place',
		capture: () => {
			if (readFor === null || readFor !== listStamp()) return null;
			const waiting = homeRead !== null;
			keepList(key, readFor, {
				place: waiting ? null : place,
				lookIn,
				name,
				players: players.kept
			} satisfies KeptPlace);
			return key;
		},
		restore: (value) => {
			key = value ?? newListKey();
			show(recallList<KeptPlace>(key, listStamp()));
		}
	});
	// SvelteKit restores at the end of a Back or Forward, so wait for it.
	const returning = $derived(navigating.type === 'popstate');
	$effect(() => {
		if (!opened && !returning) untrack(() => show(null));
	});
	$effect(() => {
		ready = opened;
	});

	function show(back: KeptPlace | null) {
		readFor = listStamp();
		homeRead = null;
		place = back?.place ?? NO_PLACE;
		lookIn = back?.lookIn ?? 'city';
		if (back) name = back.name;
		if (back?.players) players.restore(back.players);
		else players.clear();
		if (!back?.place) void startAtHome();
		opened = true;
	}

	/**
	 * The read that City still waits for, after a failure too. Null once City has the player's own
	 * place, or one the player put there. An empty City that they emptied is not waiting.
	 */
	let homeRead: Promise<OwnPlace> | null = null;

	/** The player's own place in the City field, as OPEN holds it. A failed read leaves it empty. */
	async function startAtHome() {
		const read = readPlace();
		homeRead = read;
		const own = await read.catch(() => null);
		if (homeRead !== read || !own?.region) return;
		homeRead = null;
		place = placeInput(own);
		// Search was pressed before it came.
		cityError = '';
	}

	function placeChanged() {
		homeRead = null;
		lookIn = 'city';
		cityError = '';
	}

	async function submit(event: SubmitEvent) {
		event.preventDefault();
		cityError = checkCity(place);
		nameError = checkName(name);
		if (!place.chosen || cityError || nameError) {
			await tick();
			document.getElementById(cityError ? CITY_ID : NAME_ID)?.focus();
			return;
		}
		const { region, city } = place.chosen;
		const query = { region, city: lookIn === 'region' ? '' : city, q: name.trim() };
		// Enter held or pressed again: each search counts toward the 100 a day.
		if (players.isOut(query) && readFor === listStamp()) return;
		readFor = listStamp();
		const answer = players.search(query);
		await showNote();
		if (await answer) await showNote();
	}

	let noteBox = $state<HTMLElement | null>(null);

	/**
	 * Brings the line about the search clear of the bars. Focus stays on the button or in the name
	 * box, and on a small phone the line is under the tab bar. It doesn't scroll when all of it shows.
	 */
	async function showNote() {
		await tick();
		noteBox?.scrollIntoView({ block: 'nearest' });
	}

	/** The live region: how many are listed, or why nobody is. */
	const note = $derived.by(() => {
		const { status, query, items, hasMore, message } = players;
		if (status === 'loading') return 'Searching…';
		if (status !== 'ready' || !query) return message;
		return items.length > 0 ? countText(items.length, hasMore || players.full) : noneFound(query);
	});
	const title = $derived(players.query ? resultsTitle(players.query) : '');
	const busy = $derived(players.moreStatus === 'loading');
	const rowId = (index: number) => `${uid}-row-${index}`;

	// Focus moves to the first new row, so a keyboard or screen reader player reads on from there.
	async function more() {
		const first = await players.more();
		// A newer search or the way out dropped the answer: focus is wherever the player put it since.
		if (first === 'dropped') return;
		await tick();
		if (first !== null) document.getElementById(rowId(first))?.focus();
		// The list ended between two reads and the button is gone: keep focus in the section.
		else if (!players.hasMore) section?.focus();
	}
</script>

<p class="max-w-md text-muted">Find players in a city or a region.</p>

<form role="search" novalidate class="mt-8 grid max-w-md gap-4" onsubmit={submit}>
	<LocationField
		id={CITY_ID}
		label="City"
		bind:value={place}
		error={cityError}
		{places}
		onchange={placeChanged}
	/>
	{#if both}
		<Field>
			<FieldLabel for="place-look-in">Look in</FieldLabel>
			<NativeSelect id="place-look-in" bind:value={lookIn}>
				<NativeSelectOption value="city">{both.city}</NativeSelectOption>
				<NativeSelectOption value="region">All of {both.region}</NativeSelectOption>
			</NativeSelect>
		</Field>
	{/if}
	<Field>
		<FieldLabel for={NAME_ID}>Name (optional)</FieldLabel>
		<Input
			id={NAME_ID}
			type="search"
			bind:value={name}
			{...nameA11y.attrs}
			oninput={() => (nameError = '')}
			autocomplete="off"
			autocapitalize="words"
			spellcheck="false"
			enterkeyhint="search"
		/>
		{#if nameError}<FieldError id={nameA11y.errorId}>{nameError}</FieldError>{/if}
	</Field>
	<div><Button type="submit">Search</Button></div>
	<!-- Always in the page, so a screen reader hears each change of it. -->
	<p bind:this={noteBox} role="status" aria-live="polite" class="wrap-anywhere text-muted">
		{note}
	</p>
</form>

{#if players.items.length > 0}
	<Section
		{title}
		bind:ref={section}
		tabindex={-1}
		class="wrap-anywhere outline-none"
		data-testid="place-results"
	>
		{#snippet tag()}
			{#if players.demonstration}<DemonstrationBadge />{/if}
		{/snippet}
		<ItemGroup aria-label={title}>
			<!-- Keyed by place in the list: a player repeated across two pages shows twice. -->
			{#each players.items as hit, index (index)}
				<PlayerRow
					id={rowId(index)}
					code={hit.code}
					you={myCode.status === 'ready' && myCode.code === hit.code}
					name={hit.name}
					place={[hit.city, hit.region].filter(Boolean).join(', ')}
					ratings={(hit.ratings ?? []).map((rating) => ({
						format: FORMAT_LABELS[rating.format as keyof typeof FORMAT_LABELS],
						value: rating.value,
						reliabilityLevel: rating.reliabilityLevel
					}))}
				/>
			{/each}
		</ItemGroup>
		{#if players.moreStatus === 'error'}
			<Alert variant="destructive" class="mt-4">
				<CircleAlertIcon aria-hidden="true" />
				<AlertTitle>More players didn't load.</AlertTitle>
				<AlertDescription>{players.moreMessage}</AlertDescription>
			</Alert>
		{/if}
		<div class="mt-4 flex flex-wrap items-center justify-between gap-3">
			<p class="text-base text-muted">A search by place lists at most 200 players.</p>
			{#if players.hasMore}
				<Button
					variant="outline"
					size="sm"
					aria-disabled={busy}
					aria-busy={busy}
					onclick={() => {
						if (!busy) void more();
					}}
				>
					Show more
				</Button>
			{/if}
		</div>
	</Section>
{/if}

<p class="mt-8 max-w-md text-muted">
	You choose whether other players find you this way in
	<Button variant="link" size="inline" href={resolve(ROUTES.profilePrivacy)}>
		Privacy settings
	</Button>.
</p>
