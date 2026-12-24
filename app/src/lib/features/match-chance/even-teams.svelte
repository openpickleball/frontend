<script lang="ts">
	import { onDestroy, onMount, tick, untrack } from 'svelte';
	import CircleAlertIcon from '@lucide/svelte/icons/circle-alert';
	import type { AppError } from '#lib/api/index.js';
	import type { PlayerCode } from '#lib/domain/index.js';
	import { session } from '#lib/features/auth/index.js';
	import { lookupPlayer, searchPlayers, type SearchFn } from '#lib/features/find-players/index.js';
	import { PlayerRow } from '#lib/features/players/index.js';
	import { RecordForm } from '#lib/features/record-match/index.js';
	import { Alert, AlertAction, AlertDescription, AlertTitle } from '#lib/ui/alert/index.js';
	import { Button } from '#lib/ui/button/index.js';
	import { DemonstrationBadge } from '#lib/ui/demonstration-badge/index.js';
	import { ItemGroup } from '#lib/ui/item/index.js';
	import { LoadingState } from '#lib/ui/loading-state/index.js';
	import { Section } from '#lib/ui/section/index.js';
	import {
		CHANGED_TITLE,
		CHECKING,
		CLOSER,
		EACH_PERCENT,
		EVEN_INTRO,
		EVEN_LABELS,
		EVEN_NAME,
		EVEN_PICK,
		EVEN_PLAYERS,
		EVEN_TITLE,
		MISSING_TITLE,
		OFF,
		OPENING,
		SPARSE_TITLE,
		TRY_AGAIN,
		cantSay,
		evenSentence,
		gameSentence,
		noRating,
		noteSentences,
		problemText,
		unratedSentence
	} from './copy.js';
	import { byEvenness, fetchEvenTeams, type EvenQuestion, type EvenTeams } from './even-teams.js';
	import { EstimateCheck, type ChanceDeps } from './match-chance.svelte.js';
	import PlayerForm, { type Place } from './player-form.svelte';
	import { chanceAvailable, type MatchChance } from './services.js';
	import { show } from './show.js';
	import TeamsList from './teams-list.svelte';

	/**
	 * Pick three players, press, and see the three ways to split the four of you, the most even
	 * first (frontend#916). The players and the answer live in this component's memory only, and no
	 * estimate is asked for before the press.
	 */
	let {
		own,
		name,
		search = searchPlayers,
		lookup = lookupPlayer,
		deps = { fetch: (question) => fetchEvenTeams(question), available: chanceAvailable }
	}: {
		/** Your own OPEN code. The page mounts this again for another one. */
		own: PlayerCode;
		/** Your display name, for your row in the answer. */
		name: string;
		/** Stand-ins for tests. */
		search?: SearchFn;
		lookup?: typeof lookupPlayer;
		deps?: ChanceDeps<EvenQuestion, EvenTeams>;
	} = $props();

	// The record form's slots, in doubles. Nothing is kept or sent.
	// svelte-ignore state_referenced_locally
	const form = new RecordForm(own, { lookup });
	// svelte-ignore state_referenced_locally
	const check = new EstimateCheck<EvenQuestion, EvenTeams>(own, deps);
	onMount(() => void check.open());
	function stop() {
		form.stopLookups();
		check.stop();
	}
	onDestroy(stop);
	onDestroy(session.onLeaveSignedIn(stop));

	const place = (id: keyof typeof EVEN_LABELS, slot: Place['slot']): Place => ({
		id,
		label: EVEN_LABELS[id],
		slot,
		pick: EVEN_PICK[id]
	});
	const places = $derived([
		place('second', form.partner),
		place('third', form.opponents[0]),
		place('fourth', form.opponents[1])
	]);

	const question = $derived<EvenQuestion>({
		own,
		others: places.flatMap(({ slot }) => (slot.code ? [slot.code] : []))
	});
	$effect(() => {
		const now = question;
		untrack(() => check.follow(now));
	});

	let playerForm = $state<ReturnType<typeof PlayerForm> | null>(null);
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

	/** Asks for all three again, so ratings from two moments never mix. */
	function again() {
		// Try again goes while the page waits, and focus would go with it.
		playerForm?.focusButton();
		void ask();
	}

	const nameOf = (code: string) =>
		code === own ? name : places.find(({ slot }) => slot.code === code)?.slot.name || code;

	function unrated({ unrated: codes }: MatchChance): string {
		const others = codes.filter((code) => code !== own);
		return unratedSentence('doubles', codes.includes(own), others.map(nameOf));
	}

	/** What a screen reader hears. An answer that can't be compared is an alert, which says itself. */
	function spoken(teams: EvenTeams): string {
		if (teams.kind === 'compared') return evenSentence(byEvenness(teams.pairings)[0], nameOf);
		return teams.kind === 'unrated' ? unrated(teams.answer) : '';
	}

	const uid = $props.id();
</script>

{#snippet cannotCompare(title: string, error: AppError | null)}
	<Alert variant="destructive">
		<CircleAlertIcon aria-hidden="true" />
		<AlertTitle>{title}</AlertTitle>
		<AlertDescription>{cantSay(error)}</AlertDescription>
		<AlertAction>
			<Button variant="outline" onclick={again}>{TRY_AGAIN}</Button>
		</AlertAction>
	</Alert>
{/snippet}

{#snippet players(answer: MatchChance)}
	<h3 id="{uid}-players" class="mt-8 text-base font-semibold text-secondary">{EVEN_PLAYERS}</h3>
	<ItemGroup aria-labelledby="{uid}-players">
		{#each [own, ...question.others] as code (code)}
			{const rating = $derived(answer.players.find((player) => player.code === code)?.rating)}
			<PlayerRow
				{code}
				name={nameOf(code)}
				you={code === own}
				ratings={rating ? [rating] : []}
				note={rating ? undefined : noRating('doubles')}
			/>
		{/each}
	</ItemGroup>
{/snippet}

{#if check.status === 'opening'}
	<LoadingState label={OPENING} delay={250} class="mt-8" />
{:else if check.status === 'off'}
	<p bind:this={offBox} tabindex="-1" class="mt-8 max-w-md text-muted outline-none">
		{OFF}
	</p>
{:else}
	<PlayerForm
		bind:this={playerForm}
		{own}
		{form}
		groups={[{ id: 'form-players', places }]}
		intro={EVEN_INTRO}
		button={EVEN_NAME}
		checking={check.status === 'checking'}
		{search}
		onask={() => void ask()}
	/>

	<!-- Always here, so a screen reader hears the answer come and go. -->
	<div class="sr-only" role="status" aria-live="polite" data-testid="teams-status">
		{#if check.chance}{spoken(check.chance)}{/if}
	</div>

	{#if check.status === 'checking'}
		<LoadingState label={CHECKING} class="mt-8" />
	{:else if check.error}
		{const problem = $derived(problemText(check.error))}
		<!-- An alert puts its text under its icon with large text, in a container. -->
		<div class="@container mt-8" bind:this={answerBox}>
			<Alert variant="destructive">
				<CircleAlertIcon aria-hidden="true" />
				<AlertTitle>{problem.title}</AlertTitle>
				<AlertDescription>{problem.text}</AlertDescription>
			</Alert>
		</div>
	{:else if check.chance?.kind === 'changed'}
		<!-- No rating shows: the answers don't agree on them. -->
		<div class="@container mt-8" bind:this={answerBox}>
			{@render cannotCompare(CHANGED_TITLE, null)}
		</div>
	{:else if check.chance}
		{const teams = $derived(check.chance)}
		{const answer = $derived(teams.answer)}
		<Section title={teams.kind === 'unrated' ? SPARSE_TITLE : EVEN_TITLE} bind:ref={answerBox}>
			{#snippet tag()}
				{#if answer.demonstration && answer.players.some((player) => player.rating)}
					<DemonstrationBadge />
				{/if}
			{/snippet}
			{#if teams.kind === 'unrated'}
				<p class="max-w-md text-secondary">{unrated(answer)}</p>
			{:else}
				{#if teams.kind === 'missing'}
					<div class="@container mb-8">{@render cannotCompare(MISSING_TITLE, teams.error)}</div>
				{/if}
				<p class="max-w-md text-secondary">
					{EACH_PERCENT}
					{#if teams.kind === 'compared'}{CLOSER}{/if}
				</p>
				<TeamsList pairings={teams.pairings} compared={teams.kind === 'compared'} {nameOf} />
				<div class="mt-8 grid max-w-md gap-2">
					<p class="text-muted">{gameSentence(answer)}</p>
					<p class="text-muted">{noteSentences('doubles')}</p>
				</div>
			{/if}
			{@render players(answer)}
		</Section>
	{/if}
{/if}
