<script lang="ts">
	import { onDestroy, onMount, tick, untrack, type Snippet } from 'svelte';
	import CircleAlertIcon from '@lucide/svelte/icons/circle-alert';
	import type { PlayerCode } from '#lib/domain/index.js';
	import { session } from '#lib/features/auth/index.js';
	import { lookupPlayer, searchPlayers, type SearchFn } from '#lib/features/find-players/index.js';
	import { PlayerRow } from '#lib/features/players/index.js';
	import { RecordForm } from '#lib/features/record-match/index.js';
	import { Alert, AlertDescription, AlertTitle } from '#lib/ui/alert/index.js';
	import { DemonstrationBadge } from '#lib/ui/demonstration-badge/index.js';
	import { ItemGroup } from '#lib/ui/item/index.js';
	import { LoadingState } from '#lib/ui/loading-state/index.js';
	import { Section } from '#lib/ui/section/index.js';
	import {
		CHECKING,
		LABELS,
		OFF,
		OPENING,
		OPPONENTS,
		PAGE_NAME,
		PICK,
		READY_TITLE,
		SPARSE_TITLE,
		TEAM,
		chanceSentence,
		gameSentence,
		noRating,
		noteSentences,
		problemText,
		unratedSentence
	} from './copy.js';
	import { ChanceCheck, type ChanceDeps } from './match-chance.svelte.js';
	import PlayerForm, { type Place, type PlaceGroup } from './player-form.svelte';
	import ScoreChange from './score-change.svelte';
	import type { ScoreDeps } from './score-change.svelte.js';
	import type { ScoreKind } from './score-change.js';
	import { show } from './show.js';
	import type { ChanceFormat, ChanceQuestion, MatchChance } from './services.js';

	/**
	 * Pick who plays, press, and see your team's estimated chance to win (frontend#804). The players
	 * and the answer live in this component's memory only, and nothing is asked before the press.
	 * Beside a percentage, `ScoreChange` lets you try a score (frontend#806).
	 */
	let {
		own,
		name,
		format,
		search = searchPlayers,
		lookup = lookupPlayer,
		deps,
		score,
		after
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
		score?: ScoreDeps;
		/** Shown last, and never while estimates are off or that isn't known yet. */
		after?: Snippet;
	} = $props();

	// The record form's slots: typed codes, names and who is taken, and the score to try. Nothing is
	// kept or sent.
	// svelte-ignore state_referenced_locally
	const form = new RecordForm(own, { lookup });
	// svelte-ignore state_referenced_locally
	const check = new ChanceCheck(own, deps);
	/** The kind of match to try a score for. Here, like the score, so it outlives a dropped chance. */
	let kind = $state<ScoreKind | ''>('');
	onMount(() => void check.open());
	function stop() {
		form.stopLookups();
		check.stop();
	}
	onDestroy(stop);
	onDestroy(session.onLeaveSignedIn(stop));

	$effect.pre(() => {
		const picked = format;
		untrack(() => (form.format = picked));
	});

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
	const groups = $derived<PlaceGroup[]>([
		{ id: 'form-team', title: TEAM, places: partner },
		{ id: 'form-opponents', title: OPPONENTS, places: opponents }
	]);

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

	let answerBox = $state<HTMLElement | null>(null);
	let offBox = $state<HTMLElement | null>(null);

	async function ask() {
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
		return unrated(chance.unrated);
	}
	function unrated(codes: readonly string[]): string {
		const others = codes.filter((code) => code !== own);
		return unratedSentence(format, codes.includes(own), others.map(nameOf));
	}

	const uid = $props.id();
	const sides = [
		{ side: 'team', title: TEAM },
		{ side: 'opponents', title: OPPONENTS }
	] as const;
</script>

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
	<p bind:this={offBox} tabindex="-1" class="mt-8 max-w-md text-muted outline-none">
		{OFF}
	</p>
{:else}
	<PlayerForm
		{own}
		{form}
		{groups}
		button={PAGE_NAME}
		checking={check.status === 'checking'}
		{search}
		onask={() => void ask()}
	/>

	<!-- Always here, so a screen reader hears the answer come and go. -->
	<div class="sr-only" role="status" aria-live="polite" data-testid="chance-status">
		{#if check.chance}{sentence(check.chance)}{/if}
	</div>

	{#if check.status === 'checking'}
		<LoadingState label={CHECKING} class="mt-8" />
	{:else if check.error}
		{const problem = $derived(problemText(check.error))}
		<Alert variant="destructive" class="mt-8" bind:ref={answerBox}>
			<CircleAlertIcon aria-hidden="true" />
			<AlertTitle>{problem.title}</AlertTitle>
			<AlertDescription>{problem.text}</AlertDescription>
		</Alert>
	{:else if check.chance}
		{const chance = $derived(check.chance)}
		<Section title={chance.winPercent === null ? SPARSE_TITLE : READY_TITLE} bind:ref={answerBox}>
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
		{#if chance.winPercent !== null}
			<ScoreChange {own} {form} {format} bind:kind {unrated} deps={score} />
		{/if}
	{/if}
	{@render after?.()}
{/if}
