<script lang="ts">
	import SimpleButton from './simple-button.svelte';

	let {
		label,
		name,
		value = $bindable(''),
		ref = $bindable(null),
		id,
		maxlength,
		invalid = false,
		describedBy
	}: {
		/** The visible label, such as "Your team". */
		label: string;
		/** Who and which game, for the buttons' names: "your team, game 1". */
		name: string;
		/** The score as typed. */
		value?: string;
		/** The input, so a form can move focus to its first error. */
		ref?: HTMLInputElement | null;
		/** The input's id. One is made up when not given. */
		id?: string;
		maxlength?: number;
		/** Marks the input invalid. The caller shows the error and passes its id. */
		invalid?: boolean;
		/** The id of the error or hint that describes the input. */
		describedBy?: string;
	} = $props();

	const uid = $props.id();
	const inputId = $derived(id ?? uid);

	/** Add or take away a point. A value that is not a number is left for the rules to refuse. */
	function bump(by: 1 | -1) {
		const text = value.trim();
		if (text !== '' && !/^\d+$/.test(text)) return;
		const next = Math.max(0, (text === '' ? 0 : Number(text)) + by);
		if (maxlength !== undefined && String(next).length > maxlength) return;
		value = String(next);
	}
</script>

<!--
	One score in Simple view (frontend#760): "+ 1 point" above the number and "− 1 point" below it,
	so the two opposite buttons are never side by side. Typing works too. It sits in a wrapping row
	(`flex flex-wrap gap-4`), so a game's two scores are side by side where they fit. It asks for
	10rem (`basis-40`), not a minimum, so a phone narrower than that at large text still fits it.
-->
<div class="grid min-w-0 grow basis-40 gap-2">
	<label for={inputId} class="font-semibold">{label}</label>
	<SimpleButton type="button" aria-label="+ 1 point, {name}" onclick={() => bump(1)}>
		+ 1 point
	</SimpleButton>
	<input
		bind:this={ref}
		bind:value
		id={inputId}
		inputmode="numeric"
		autocomplete="off"
		{maxlength}
		aria-invalid={invalid ? 'true' : undefined}
		aria-describedby={describedBy}
		class={[
			'min-h-16 w-full rounded-xl border-3 bg-surface px-4 py-2 text-center text-3xl font-semibold text-secondary tabular-nums',
			invalid ? 'border-danger' : 'border-field'
		]}
	/>
	<SimpleButton type="button" aria-label="− 1 point, {name}" onclick={() => bump(-1)}>
		− 1 point
	</SimpleButton>
</div>
