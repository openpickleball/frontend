<script lang="ts">
	import { tick } from 'svelte';
	import { SCORE_INPUT_MAX_LENGTH, type FieldErrors } from '#lib/domain/index.js';
	import { Button } from '#lib/ui/button/index.js';
	import { FieldError, fieldA11y } from '#lib/ui/field/index.js';
	import { Input } from '#lib/ui/input/index.js';
	import type { RecordForm } from '../form.svelte.js';

	/**
	 * The score of each game: a row with two boxes, Add and Remove. The first column is the player's
	 * own team, or an organizer's first team. A row's boxes are `game-0-a` and `game-0-b`, so there
	 * is one of these on a page.
	 */
	let {
		form,
		errors,
		words
	}: {
		/** Holds the games. */
		form: RecordForm;
		/** What to show under a game (`games.0`) and under them all (`games`). Other keys are left. */
		errors: FieldErrors;
		/** What the page calls each team: over its column, and in its boxes' names. */
		words: { columnA: string; columnB: string; pointsA: string; pointsB: string };
	} = $props();

	async function addGame() {
		if (!form.addGame()) return;
		await tick();
		document.getElementById(`game-${form.games.length - 1}-a`)?.focus();
	}

	/** Keep focus in the games: the row now in this place, else the one before, else the add button. */
	async function removeGame(index: number) {
		form.removeGame(index);
		await tick();
		const target =
			document.getElementById(`game-${index}-a`) ??
			document.getElementById(`game-${index - 1}-a`) ??
			document.getElementById('add-game');
		target?.focus();
	}

	const gameA11y = (index: number) =>
		fieldA11y({ id: `game-${index}`, error: errors[`games.${index}`]?.[0] ?? '' });
</script>

<div class="grid max-w-sm grid-cols-1">
	<div class="flex flex-wrap items-center gap-x-2 pb-2 text-xs text-faint" aria-hidden="true">
		<span class="w-20"></span>
		<!-- Laid out like a row's two boxes, so each word stays over its box. With large text the
		     second word can be wider than its box: it then takes room from the gap, not from the
		     page's margin (frontend#853). -->
		<span class="flex min-w-0 items-center gap-x-2">
			<span class="w-16 min-w-0 text-center">{words.columnA}</span><span class="w-4"></span><span
				class="w-16 min-w-min text-center"
			>
				{words.columnB}
			</span>
		</span>
	</div>
	{#each form.games as game, index (index)}
		{const gameError = $derived(errors[`games.${index}`]?.[0] ?? '')}
		{const a11y = $derived(gameA11y(index))}
		<!-- A row's error waits for submit. Shown on blur, it would push the submit button down
		     before the click lands, and the first click would miss. -->
		<div
			class="grid grid-cols-1 gap-1.5 border-t border-line py-2.5"
			role="group"
			aria-label="Game {index + 1}"
		>
			<!-- Wraps on the narrowest phones, where Remove does not fit on the line. -->
			<div class="flex flex-wrap items-center gap-x-2">
				<span class="w-20 text-base font-semibold text-secondary">Game {index + 1}</span>
				<!-- The two scores stay together on one line, and narrow when large text leaves less
				     room than their widths (frontend#844). -->
				<div class="flex min-w-0 items-center gap-x-2">
					<Input
						id="game-{index}-a"
						bind:value={game.a}
						class="w-16 px-0 text-center text-lg font-semibold tabular-nums"
						inputmode="numeric"
						autocomplete="off"
						maxlength={SCORE_INPUT_MAX_LENGTH}
						aria-label="Game {index + 1}, {words.pointsA}"
						{...a11y.attrs}
					/>
					<span class="w-4 text-center text-muted" aria-hidden="true">–</span>
					<Input
						id="game-{index}-b"
						bind:value={game.b}
						class="w-16 px-0 text-center text-lg font-semibold tabular-nums"
						inputmode="numeric"
						autocomplete="off"
						maxlength={SCORE_INPUT_MAX_LENGTH}
						aria-label="Game {index + 1}, {words.pointsB}"
						{...a11y.attrs}
					/>
				</div>
				{#if form.canRemoveGame}
					<Button
						type="button"
						variant="ghost"
						class="ml-auto min-h-11 px-3 text-sm font-normal text-muted hover:text-secondary"
						aria-label="Remove game {index + 1}"
						onclick={() => removeGame(index)}
					>
						Remove
					</Button>
				{/if}
			</div>
			{#if gameError}
				<FieldError id={a11y.errorId}>{gameError}</FieldError>
			{/if}
		</div>
	{/each}
	{#if errors.games}
		<FieldError id="games-error">{errors.games[0]}</FieldError>
	{/if}
</div>
<div>
	{#if form.canAddGame}
		<Button
			id="add-game"
			type="button"
			variant="ghost"
			size="sm"
			class="mt-2 min-h-11 px-3"
			onclick={addGame}
		>
			<span aria-hidden="true">+</span> Add a game
		</Button>
	{/if}
	<p class="mt-2 text-sm text-faint">Up to 5 games.</p>
</div>
