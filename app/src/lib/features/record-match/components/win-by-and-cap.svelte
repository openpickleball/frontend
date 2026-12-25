<script lang="ts">
	import { tick } from 'svelte';
	import ChevronDownIcon from '@lucide/svelte/icons/chevron-down';
	import { SCORE_INPUT_MAX_LENGTH, type WinBy } from '#lib/domain/index.js';
	import { FieldError, fieldA11y } from '#lib/ui/field/index.js';
	import { Input } from '#lib/ui/input/index.js';
	import { Label } from '#lib/ui/label/index.js';
	import { Segmented } from '#lib/ui/segmented/index.js';

	/**
	 * The win-by margin and the score cap, behind one row, since most players never change them. The
	 * row starts open when one is not the usual, an error in either opens it, and it can't be closed
	 * over an error. Closed, it says what is set.
	 */
	let {
		id,
		winById,
		scoreCapId,
		winBy = $bindable(),
		scoreCap = $bindable(),
		winByError = '',
		scoreCapError = '',
		note
	}: {
		/** The row's id. */
		id: string;
		winById: string;
		scoreCapId: string;
		winBy: WinBy;
		/** The cap as typed. Empty means none. */
		scoreCap: string;
		/** A message for this setting. Empty means it is fine. */
		winByError?: string;
		scoreCapError?: string;
		/** What the two settings apply to. The open row starts with it. */
		note?: string;
	} = $props();

	const SCORE_CAP_HELP = 'The score a game ends at, even without the win-by margin.';
	const noteId = $derived(`${id}-note`);
	const before = $derived(note ? [noteId] : []);
	const winByA11y = $derived(fieldA11y({ id: winById, error: winByError, before }));
	const scoreCapA11y = $derived(
		fieldA11y({
			id: scoreCapId,
			error: scoreCapError,
			hint: SCORE_CAP_HELP,
			keepHint: true,
			before
		})
	);

	let open = $state(winBy !== 2 || scoreCap.trim() !== '');
	const hasError = $derived(winByError !== '' || scoreCapError !== '');
	$effect.pre(() => {
		if (hasError) open = true;
	});
	/** What the closed row says is set, such as "Win by 1, score cap 15". */
	const closedText = $derived.by(() => {
		const cap = scoreCap.trim();
		if (winBy === 2) return cap && `Score cap ${cap}`;
		return `Win by ${winBy}${cap && `, score cap ${cap}`}`;
	});

	let row = $state<HTMLElement | null>(null);
	/** Opens the row and moves focus to it, for a link that points here. */
	export async function show(): Promise<void> {
		open = true;
		await tick();
		row?.focus();
	}
</script>

<details bind:open class="group/settings">
	<!-- A press can't close the row over an error. -->
	<summary
		bind:this={row}
		{id}
		class="flex min-h-11 cursor-pointer list-none items-center gap-2 text-base font-semibold text-secondary [&::-webkit-details-marker]:hidden"
		onclick={(event) => {
			if (hasError) event.preventDefault();
		}}
	>
		<ChevronDownIcon
			class="size-5 shrink-0 text-muted transition-transform group-open/settings:rotate-180 motion-reduce:transition-none"
			aria-hidden="true"
		/>
		<span class="flex min-w-0 flex-wrap gap-x-2">
			<span>Win by and score cap</span>
			{#if !open && closedText}
				<!-- A pause between the two for a screen reader. -->
				<span class="sr-only">,</span>
				<span class="font-normal text-muted">{closedText}</span>
			{/if}
		</span>
	</summary>
	<div class="mt-2 grid gap-4">
		{#if note}
			<p id={noteId} class="max-w-md text-base text-muted">{note}</p>
		{/if}
		<div class="grid gap-2">
			<Segmented
				id={winById}
				name="win-by"
				label="Win by"
				options={[
					{ value: '2', label: '2' },
					{ value: '1', label: '1' }
				]}
				bind:value={() => String(winBy), (v) => (winBy = Number(v) as WinBy)}
				{...winByA11y.attrs}
			/>
			{#if winByError}
				<FieldError id={winByA11y.errorId}>{winByError}</FieldError>
			{/if}
		</div>
		<div class="grid gap-2">
			<Label for={scoreCapId}>Score cap (optional)</Label>
			<Input
				id={scoreCapId}
				bind:value={scoreCap}
				class="w-20 text-center tabular-nums"
				inputmode="numeric"
				autocomplete="off"
				maxlength={SCORE_INPUT_MAX_LENGTH}
				{...scoreCapA11y.attrs}
			/>
			<p id={scoreCapA11y.hintId} class="max-w-md text-base text-muted">{SCORE_CAP_HELP}</p>
			{#if scoreCapError}
				<FieldError id={scoreCapA11y.errorId}>{scoreCapError}</FieldError>
			{/if}
		</div>
	</div>
</details>
