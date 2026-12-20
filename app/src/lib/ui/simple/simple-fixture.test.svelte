<script lang="ts">
	import HouseIcon from '@lucide/svelte/icons/house';
	import { onMount } from 'svelte';
	import {
		SimpleButton,
		SimpleChoices,
		SimpleDone,
		SimplePage,
		SimpleTextField,
		type SimpleChoice
	} from './index.js';

	let {
		part,
		variant = 'outline',
		href,
		error,
		onclick,
		fieldClass,
		fieldDescribedBy
	}: {
		part: 'button' | 'choices' | 'text-field' | 'page' | 'page-busy' | 'done';
		variant?: 'filled' | 'outline';
		href?: string;
		error?: string;
		onclick?: () => void;
		fieldClass?: string;
		fieldDescribedBy?: string;
	} = $props();

	const options: SimpleChoice[] = [
		{ value: 'singles', label: 'Singles', hint: 'One player on each side' },
		{ value: 'doubles', label: 'Doubles' }
	];
	let format = $state('');
	let score = $state('');
	let busyInput = $state<HTMLInputElement | null>(null);
	onMount(() => {
		// A page part that takes focus itself, as a form's first error does.
		if (part === 'page-busy') busyInput?.focus();
	});
</script>

{#if part === 'button'}
	<SimpleButton {variant} {href} {onclick} icon={HouseIcon}>Back to Home</SimpleButton>
{:else if part === 'choices'}
	<SimpleChoices legend="What did you play?" name="format" {options} {error} bind:value={format} />
	<output data-testid="value">{format}</output>
{:else if part === 'text-field'}
	<SimpleTextField
		label="Your score"
		hint="Points in game 1"
		{error}
		inputmode="numeric"
		class={fieldClass}
		aria-describedby={fieldDescribedBy}
		bind:value={score}
	/>
	<p id="made-up-note">Ask the other team first.</p>
	<output data-testid="value">{score}</output>
{:else if part === 'page'}
	<SimplePage title="Check a score"><p>Body text</p></SimplePage>
{:else if part === 'page-busy'}
	<SimplePage title="Check a score">
		<input aria-label="First error" bind:this={busyInput} />
	</SimplePage>
{:else}
	<SimpleDone title="Score sent">
		<p>We told the other team.</p>
		{#snippet actions()}
			<SimpleButton href="/record" variant="filled">Record another match</SimpleButton>
		{/snippet}
	</SimpleDone>
{/if}
