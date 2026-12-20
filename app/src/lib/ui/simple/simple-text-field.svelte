<script lang="ts">
	import type { HTMLInputAttributes } from 'svelte/elements';
	import SimpleError from './simple-error.svelte';

	let {
		label,
		hint,
		error,
		value = $bindable(''),
		ref = $bindable(null),
		...restProps
	}: Omit<HTMLInputAttributes, 'value' | 'id'> & {
		label: string;
		/** A line under the label, read with the field. */
		hint?: string;
		/** Shown above the field, read with it, and marks it invalid. */
		error?: string;
		value?: string;
		/** The input, so a form can move focus to its first error. */
		ref?: HTMLInputElement | null;
	} = $props();

	const uid = $props.id();
	const describedBy = $derived(
		[hint && `${uid}-hint`, error && `${uid}-error`].filter(Boolean).join(' ') || undefined
	);
</script>

<div class="grid gap-2">
	<label for={uid} class="font-semibold">{label}</label>
	{#if hint}<p id="{uid}-hint" class="text-muted">{hint}</p>{/if}
	{#if error}<SimpleError id="{uid}-error" text={error} />{/if}
	<input
		bind:this={ref}
		bind:value
		id={uid}
		aria-invalid={error ? 'true' : undefined}
		aria-describedby={describedBy}
		class={[
			'min-h-16 w-full rounded-xl border-3 bg-surface px-4 py-2 text-secondary outline-none focus-visible:border-secondary',
			error ? 'border-danger' : 'border-field'
		]}
		{...restProps}
	/>
</div>
