<script lang="ts" module>
	/** One option of a `SimpleChoices`. */
	export interface SimpleChoice {
		value: string;
		label: string;
		/** A line under the label, part of the option's name. */
		hint?: string;
	}
</script>

<script lang="ts">
	import SimpleError from './simple-error.svelte';

	let {
		legend,
		name,
		options,
		value = $bindable(''),
		error
	}: {
		/** The question, which names the group. */
		legend: string;
		name: string;
		options: SimpleChoice[];
		value?: string;
		/** Shown above the options and read with each one. */
		error?: string;
	} = $props();

	const uid = $props.id();
	const errorId = `${uid}-error`;
</script>

<!-- Native radio buttons in a fieldset: the browser gives the arrow keys and the group's name. -->
<!-- `wrap-break-word`: a label moves under its radio before a word breaks (see SimpleButton). -->
<fieldset class="grid min-w-0 gap-4 wrap-break-word">
	<legend class="mb-4 font-semibold">{legend}</legend>
	{#if error}<SimpleError id={errorId} text={error} />{/if}
	{#each options as option (option.value)}
		<label
			class="flex min-h-16 min-w-0 cursor-pointer flex-wrap items-center gap-4 rounded-2xl border-3 border-field bg-primary px-simple-inline py-3 font-semibold has-checked:border-secondary has-checked:bg-surface has-focus-visible:focus-ring"
		>
			<input
				type="radio"
				{name}
				value={option.value}
				bind:group={value}
				aria-describedby={error ? errorId : undefined}
				class="size-7 shrink-0 accent-secondary outline-none"
			/>
			<span class="max-w-full grow basis-0">
				{option.label}
				{#if option.hint}<span class="block font-normal text-muted">{option.hint}</span>{/if}
			</span>
		</label>
	{/each}
</fieldset>
