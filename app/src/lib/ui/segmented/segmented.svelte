<script lang="ts">
	import { FieldLegend, FieldSet } from '#lib/ui/field/index.js';
	import { RadioGroup, RadioGroupItem } from '#lib/ui/radio-group/index.js';

	/**
	 * A segmented control: one choice from a few, as pills in a rounded track. It is a radio group
	 * named by its legend, so arrow keys move between the pills and pick one.
	 */
	let {
		id,
		name,
		label,
		hideLabel = false,
		options,
		value = $bindable(),
		class: className,
		...a11y
	}: {
		/** The radio group's id, for focus after an error. */
		id?: string;
		'aria-invalid'?: 'true' | undefined;
		'aria-describedby'?: string | undefined;
		/** Names the radio group. */
		name: string;
		label: string;
		/**
		 * Hides the label from view but keeps it as the group's name for a screen reader, for a page
		 * where the choices name themselves (the format picker).
		 */
		hideLabel?: boolean;
		/** `count`, when set, follows the label, such as "Needs you 3", and is part of its name. */
		options: readonly {
			value: string;
			label: string;
			count?: number;
			/** Turned off: the pill stays, so the control looks alike on every page, but cannot be picked. */
			disabled?: boolean;
			/** Why it is off, as its tooltip and its description for a screen reader. */
			hint?: string;
		}[];
		value: string;
		/** Classes for the track, for example to let the pills wrap. */
		class?: string;
	} = $props();
</script>

<FieldSet>
	<FieldLegend variant="label" class={hideLabel ? 'sr-only' : undefined}>{label}</FieldLegend>
	<RadioGroup bind:value {id} {name} orientation="horizontal" class={className} {...a11y}>
		{#each options as option (option.value)}
			<!-- With a count, the pill's name says it with a comma, "Needs you, 3", rather than run the
			     two together. -->
			<RadioGroupItem
				value={option.value}
				disabled={option.disabled}
				title={option.disabled ? option.hint : undefined}
				{...option.disabled && option.hint ? { 'aria-description': option.hint } : {}}
				aria-label={option.count === undefined ? undefined : `${option.label}, ${option.count}`}
			>
				{option.label}
				{#if option.count !== undefined}
					<span class="ms-1.5 font-normal tabular-nums" data-testid="pill-count">
						{option.count}
					</span>
				{/if}
			</RadioGroupItem>
		{/each}
	</RadioGroup>
</FieldSet>
