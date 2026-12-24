<script lang="ts">
	import PlusIcon from '@lucide/svelte/icons/plus';
	import TrashIcon from '@lucide/svelte/icons/trash';
	import SimpleButton from './simple-button.svelte';
	import SimpleError from './simple-error.svelte';
	import SimpleScoreField from './simple-score-field.svelte';

	let {
		games = $bindable([]),
		labels,
		errorOf = () => undefined,
		maxlength,
		canAdd,
		canRemove,
		onadd,
		onremove
	}: {
		/** Each game's two scores as typed. The fields write to them. */
		games?: { a: string; b: string }[];
		/** Who each score is, such as "Your team" and "Other team". */
		labels: { a: string; b: string };
		/** A game's error, by its index. */
		errorOf?: (index: number) => string | undefined;
		maxlength?: number;
		/** Whether "Add a game" shows. */
		canAdd: boolean;
		/** Whether each game has its "Remove game N". */
		canRemove: boolean;
		onadd: () => void;
		onremove: (index: number) => void;
	} = $props();
</script>

<!--
	Simple view's games (frontend#760, #761): one fieldset per game, named "Game N", with its error
	above two SimpleScoreFields (ids `game-N-a` and `game-N-b`), then "Remove game N", then "Add a
	game" after the last one. The caller owns the rules and the limits.
-->
{#each games as game, index (index)}
	{const gameError = $derived(errorOf(index))}
	{const errorId = $derived(gameError ? `game-${index}-error` : undefined)}
	<fieldset class="grid min-w-0 gap-4">
		<legend class="mb-4 font-semibold">Game {index + 1}</legend>
		{#if gameError}<SimpleError id="game-{index}-error" text={gameError} />{/if}
		<div class="flex flex-wrap gap-4">
			<SimpleScoreField
				id="game-{index}-a"
				label={labels.a}
				name="{labels.a.toLowerCase()}, game {index + 1}"
				bind:value={game.a}
				{maxlength}
				invalid={gameError !== undefined}
				describedBy={errorId}
			/>
			<SimpleScoreField
				id="game-{index}-b"
				label={labels.b}
				name="{labels.b.toLowerCase()}, game {index + 1}"
				bind:value={game.b}
				{maxlength}
				invalid={gameError !== undefined}
				describedBy={errorId}
			/>
		</div>
		{#if canRemove}
			<SimpleButton type="button" icon={TrashIcon} onclick={() => onremove(index)}>
				Remove game {index + 1}
			</SimpleButton>
		{/if}
	</fieldset>
{/each}
{#if canAdd}
	<SimpleButton id="add-game" type="button" icon={PlusIcon} onclick={onadd}>
		Add a game
	</SimpleButton>
{/if}
