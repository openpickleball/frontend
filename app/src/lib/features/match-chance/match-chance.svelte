<script lang="ts">
	import { onDestroy, onMount, tick, untrack } from 'svelte';
	import CircleAlertIcon from '@lucide/svelte/icons/circle-alert';
	import type { PlayerCode } from '#lib/domain/index.js';
	import { session } from '#lib/features/auth/index.js';
	import { lookupPlayer, searchPlayers, type SearchFn } from '#lib/features/find-players/index.js';
	import { PlayerRow } from '#lib/features/players/index.js';
	import { PlayerSlot, RecordForm, type Slot } from '#lib/features/record-match/index.js';
	import { Alert, AlertDescription, AlertTitle } from '#lib/ui/alert/index.js';
	import { Button } from '#lib/ui/button/index.js';
	import { DemonstrationBadge } from '#lib/ui/demonstration-badge/index.js';
	import { FieldLegend, FieldSet } from '#lib/ui/field/index.js';
	import { ItemGroup } from '#lib/ui/item/index.js';
	import { LoadingState } from '#lib/ui/loading-state/index.js';
	import { Section, sectionClass } from '#lib/ui/section/index.js';
	import { Spinner } from '#lib/ui/spinner/index.js';
	import { cn } from '#lib/ui/utils.js';
	import {
		CHECKING,
		FORM_TITLE,
		LABELS,
		OFF,
		OPENING,
		OPPONENTS,
		PAGE_NAME,
		PICK,
		READY_TITLE,
		SPARSE_TITLE,
		TEAM,
		TWICE,
		chanceSentence,
		gameSentence,
		noRating,
		noteSentences,
		problemText,
		unratedSentence
	} from './copy.js';
	import { ChanceCheck, type ChanceDeps } from './match-chance.svelte.js';
	import type { ChanceFormat, ChanceQuestion, MatchChance } from './services.js';

	/**
	 * Pick who plays, press, and see your team's estimated chance to win (frontend#804). The players
	 * and the answer live in this component's memory only, and nothing is asked before the press.
	 */
	let {
		own,
		name,
		format,
		search = searchPlayers,
		lookup = lookupPlayer,
		deps
	}: {
		/** Your own OPEN code. The page mounts this again for another one. */
		own: PlayerCode;
		/** Your display name, for your row in the answer. */
		name: string;
		/** The page's picked format. */
		format: ChanceFormat;
		/** Stand-ins for tests. */
		search?: SearchFn;
		lookup?: typeof lookupPlayer;
		deps?: ChanceDeps;
	} = $props();

	// The record form's slots: typed codes, names and who is taken. Nothing is kept or sent.
	// svelte-ignore state_referenced_locally
	const form = new RecordForm(own, { lookup });
	// svelte-ignore state_referenced_locally
	const check = new ChanceCheck(own, deps);
	onMount(() => void check.open());
	function stop() {
		form.stopLookups();
		check.stop();
	}
	onDestroy(stop);
	onDestroy(session.onLeaveSignedIn(stop));

	/** Set by a press with something missing. Empty boxes are no error before that. */
	let pressed = $state(false);
	$effect.pre(() => {
		const picked = format;
		untrack(() => {
			if (form.format === picked) return;
			form.format = picked;
			pressed = false;
		});
	});

	type Place = { id: string; label: string; slot: Slot; pick: string };
	const partner = $derived<Place[]>(
		form.doubles
			? [{ id: 'partner', label: LABELS.partner, slot: form.partner, pick: PICK.partner }]
			: []
	);
	const opponents = $derived<Place[]>(
		form.visibleOpponents.map((slot, index) => {
			const which = !form.doubles ? 'opponent' : index === 0 ? 'first' : 'second';
			return { id: `opponent-${index}`, label: LABELS[which], slot, pick: PICK[which] };
		})
	);
	const places = $derived([...partner, ...opponents]);

	/** What is wrong with a slot. A partner kept from doubles can be picked again in singles. */
	function errorOf(place: Place): string {
		if (place.slot.error) return place.slot.error;
		if (!pressed) return '';
		if (!place.slot.code) return place.pick;
		const before = places.slice(0, places.indexOf(place));
		return before.some((other) => other.slot.code === place.slot.code) ? TWICE : '';
	}

	/** Only the slots in use: singles leaves a partner and a second opponent out. */
	const question = $derived<ChanceQuestion>({
		format,
		team: form.input.teamA,
		opponents: form.input.teamB
	});
	$effect(() => {
		const now = question;
		untrack(() => check.follow(now));
	});

	/** Room for the top bar and a phone's tab bar, on everything that `show` or an answer scrolls to. */
	const clearOfBars = 'scroll-mt-20 scroll-mb-28';
	let answerBox = $state<HTMLElement | null>(null);
	let offBox = $state<HTMLElement | null>(null);

	/**
	 * A box that loses focus shows its error, which would move the button away before the pointer
	 * comes up, and the press would be lost. So a press leaves focus where it is, and `onsubmit`
	 * checks every box.
	 */
	function keepFocus(event: MouseEvent) {
		event.preventDefault();
	}

	/**
	 * Focuses an element and scrolls each of `parts` clear of the bars. When they don't all fit, the
	 * last one wins. Focus alone would leave an element behind a bar, and scrolls nothing for one that
	 * has focus already.
	 */
	function show(element: HTMLElement, parts: (Element | null)[]) {
		element.focus({ preventScroll: true });
		for (const part of parts) part?.scrollIntoView({ block: 'nearest' });
	}

	async function onsubmit(event: SubmitEvent) {
		event.preventDefault();
		// The button is aria-disabled while it waits, so a press can still land here.
		if (check.status === 'checking') return;
		for (const { slot } of places) form.commit(slot);
		pressed = true;
		const wrong = places.find((place) => errorOf(place));
		if (wrong) {
			await tick();
			// The box or the chip's remove button, with its message, and its team's name when it fits.
			const control = document.getElementById(wrong.id);
			if (control)
				show(control, [control.closest('[role="group"]'), control.closest('[data-place]')]);
			return;
		}
		pressed = false;
		// A press leaves focus in the box it came from (`keepFocus`), which is a chip from now on.
		event.submitter?.focus({ preventScroll: true });
		if (!(await check.ask(question))) return;
		await tick();
		// The form and its button are gone once estimates are off.
		if (offBox) show(offBox, [offBox]);
		// Focus is on the button, and the answer can be under a phone's tab bar.
		answerBox?.scrollIntoView({ block: 'nearest' });
	}

	const nameOf = (code: string) =>
		code === own ? name : places.find(({ slot }) => slot.code === code)?.slot.name || code;

	/** The answer in one or two sentences: on the page, and what a screen reader hears. */
	function sentence(chance: MatchChance): string {
		if (chance.winPercent !== null) return chanceSentence(chance.format, chance.winPercent);
		const others = chance.unrated.filter((code) => code !== own);
		return unratedSentence(chance.format, chance.unrated.includes(own), others.map(nameOf));
	}

	const uid = $props.id();
	const sides = [
		{ side: 'team', title: TEAM },
		{ side: 'opponents', title: OPPONENTS }
	] as const;
</script>

{#snippet slotBox(place: Place)}
	<div class={clearOfBars} data-place>
		<PlayerSlot
			id={place.id}
			label={place.label}
			code={place.slot.code}
			name={place.slot.name}
			notFound={place.slot.notFound}
			exclude={form.taken}
			{search}
			onpick={(hit) => form.choose(place.slot, hit)}
			bind:text={place.slot.text}
			error={errorOf(place)}
			oncommit={() => form.commit(place.slot)}
			onremove={() => form.remove(place.slot)}
		/>
	</div>
{/snippet}

{#snippet players(chance: MatchChance)}
	{#each sides as { side, title } (side)}
		<h3 id="{uid}-{side}" class="mt-8 text-base font-semibold text-secondary">{title}</h3>
		<ItemGroup aria-labelledby="{uid}-{side}">
			{#each chance.players.filter((player) => player.side === side) as player (player.code)}
				<PlayerRow
					code={player.code}
					name={nameOf(player.code)}
					you={player.code === own}
					ratings={player.rating ? [player.rating] : []}
					note={player.rating ? undefined : noRating(chance.format)}
				/>
			{/each}
		</ItemGroup>
	{/each}
{/snippet}

{#if check.status === 'opening'}
	<LoadingState label={OPENING} delay={250} class="mt-8" />
{:else if check.status === 'off'}
	<p
		bind:this={offBox}
		tabindex="-1"
		class={cn('mt-8 max-w-md text-muted outline-none', clearOfBars)}
	>
		{OFF}
	</p>
{:else}
	<form {onsubmit} novalidate>
		<FieldSet class={cn(sectionClass, 'gap-8')}>
			<FieldLegend>{FORM_TITLE}</FieldLegend>
			<!-- Each team is a container, so its slots can tell large text from the room they have. -->
			<div
				class={cn('@container grid gap-4', clearOfBars)}
				role="group"
				aria-labelledby="{uid}-form-team"
			>
				<h2 id="{uid}-form-team" class="text-base font-semibold text-secondary">{TEAM}</h2>
				<PlayerSlot
					id="you"
					label={LABELS.you}
					code={own}
					locked
					oncommit={() => {}}
					onremove={() => {}}
				/>
				{#each partner as place (place.id)}{@render slotBox(place)}{/each}
			</div>
			<div
				class={cn('@container grid gap-4', clearOfBars)}
				role="group"
				aria-labelledby="{uid}-form-opponents"
			>
				<h2 id="{uid}-form-opponents" class="text-base font-semibold text-secondary">
					{OPPONENTS}
				</h2>
				{#each opponents as place (place.id)}{@render slotBox(place)}{/each}
			</div>
			<div>
				<!-- Wraps at large text, so it never widens the page. -->
				<Button
					type="submit"
					aria-disabled={check.status === 'checking'}
					class="whitespace-normal"
					onmousedown={keepFocus}
				>
					{#if check.status === 'checking'}<Spinner />{/if}
					{PAGE_NAME}
				</Button>
			</div>
		</FieldSet>
	</form>

	<!-- Always here, so a screen reader hears the answer come and go. -->
	<div class="sr-only" role="status" aria-live="polite" data-testid="chance-status">
		{#if check.chance}{sentence(check.chance)}{/if}
	</div>

	{#if check.status === 'checking'}
		<LoadingState label={CHECKING} class="mt-8" />
	{:else if check.error}
		{@const problem = problemText(check.error)}
		<Alert variant="destructive" class={cn('mt-8', clearOfBars)} bind:ref={answerBox}>
			<CircleAlertIcon aria-hidden="true" />
			<AlertTitle>{problem.title}</AlertTitle>
			<AlertDescription>{problem.text}</AlertDescription>
		</Alert>
	{:else if check.chance}
		{@const chance = check.chance}
		<Section
			title={chance.winPercent === null ? SPARSE_TITLE : READY_TITLE}
			class={clearOfBars}
			bind:ref={answerBox}
		>
			{#snippet tag()}
				{#if chance.demonstration && chance.players.some((player) => player.rating)}
					<DemonstrationBadge />
				{/if}
			{/snippet}
			{#if chance.winPercent !== null}
				<p class="text-5xl font-semibold text-secondary tabular-nums" data-testid="win-percent">
					{chance.winPercent}%
				</p>
				<div class="mt-4 grid max-w-md gap-2">
					<p class="text-secondary">{sentence(chance)}</p>
					<p class="text-muted">{gameSentence(chance)}</p>
					<p class="text-muted">{noteSentences(chance.format)}</p>
				</div>
			{:else}
				<p class="max-w-md text-secondary">{sentence(chance)}</p>
			{/if}
			{@render players(chance)}
		</Section>
	{/if}
{/if}
