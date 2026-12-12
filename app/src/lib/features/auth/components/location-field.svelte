<script lang="ts">
	import { onDestroy, untrack } from 'svelte';
	import type { CityInput } from '#lib/domain/index.js';
	import { PlaceSearch } from '#lib/features/places/index.js';
	import * as Combobox from '#lib/ui/combobox/index.js';
	import { Field, FieldError, FieldLabel, fieldA11y } from '#lib/ui/field/index.js';
	import { Input } from '#lib/ui/input/index.js';

	/** The space between the field and the list, in pixels. */
	const LIST_GAP = 6;

	let {
		id,
		label,
		value = $bindable({ text: '', chosen: null }),
		error = '',
		locked = false,
		places = new PlaceSearch(),
		onchange
	}: {
		id: string;
		label: string;
		/** The typed text, and the suggestion picked for it, if any. */
		value?: CityInput;
		/** A message for this field. Empty means the field is fine. */
		error?: string;
		/**
		 * Disabled, and never asks for suggestions. Sign-up locks it before the age check passes;
		 * Profile details locks it while a save is in flight, so no edit is lost, and gives focus
		 * back after.
		 */
		locked?: boolean;
		/** The suggestions. Tests pass one with a stand-in search. */
		places?: PlaceSearch;
		/** Called with every new value. */
		onchange?: (next: CityInput) => void;
	} = $props();

	const a11y = $derived(fieldA11y({ id, error }));
	onDestroy(() => places.clear());

	/** Whether the player wants the list open: they typed, and Escape or a pick has not closed it. */
	let wanted = $state(false);
	const showList = $derived(wanted && !locked && places.items.length > 0);
	/** Why there are no suggestions: the search failed or found nothing. A field error takes its place. */
	const note = $derived(error ? '' : places.message);

	let input = $state<HTMLElement | null>(null);
	let list = $state<HTMLElement | null>(null);
	let side = $state<'top' | 'bottom'>('bottom');

	/** Goes up to give the options new nodes. */
	let round = $state(0);

	// Bits UI leaves two things undone when the results of an open list change. The options that
	// are still listed keep their nodes, and with them the player's highlight.
	$effect(() => {
		void places.items;
		untrack(() => {
			// It can't see that the list has grown, because the list is already cut to the space on
			// its side. So pick the side again.
			side = sideThatFits();
			// It highlights the first option only when an option is added. So when the highlighted
			// one is gone, add them all again, from the top of the list.
			const highlighted = input?.getAttribute('aria-activedescendant');
			if (highlighted && !document.getElementById(highlighted)) {
				list?.firstElementChild?.scrollTo(0, 0);
				round += 1;
			}
		});
	});

	/** Below the field if the whole list fits there, otherwise the side with more room. */
	function sideThatFits() {
		const options = list?.firstElementChild;
		if (!input || !list || !options) return 'bottom';
		const height = list.offsetHeight + options.scrollHeight - options.clientHeight;
		const field = input.getBoundingClientRect();
		// What the player can see, without the on-screen keyboard.
		const view = window.visualViewport;
		const top = view?.offsetTop ?? 0;
		const bottom = top + (view?.height ?? window.innerHeight);
		const above = field.top - top - LIST_GAP;
		const below = bottom - field.bottom - LIST_GAP;
		return height <= below || below >= above ? 'bottom' : 'top';
	}

	// Relocked (the age is being changed): drop any search still waiting and close the list.
	$effect(() => {
		if (!locked) return;
		untrack(() => {
			places.clear();
			wanted = false;
		});
	});

	function set(next: CityInput) {
		value = next;
		onchange?.(next);
	}

	function oninput(event: Event) {
		const text = (event.currentTarget as HTMLInputElement).value;
		// Any edit forgets the picked place: only a place from the list is sent.
		set({ text, chosen: null });
		if (locked) return;
		places.query(text);
		wanted = true;
	}

	function pick(label: string) {
		const place = places.items.find((item) => item.label === label);
		if (!place) return;
		set({ text: place.label, chosen: { city: place.city, region: place.region } });
		wanted = false;
		places.clear();
	}
</script>

<Field>
	<FieldLabel for={id}>{label}</FieldLabel>
	<Combobox.Root
		type="single"
		bind:open={() => showList, (open) => (wanted = open)}
		bind:value={() => (value.chosen ? value.text : ''), pick}
		inputValue={value.text}
	>
		<Combobox.Input
			bind:ref={input}
			{id}
			{oninput}
			disabled={locked}
			{...a11y.attrs}
			type="text"
			autocomplete="off"
		>
			{#snippet child({ props })}
				<Input {...props} />
			{/snippet}
		</Combobox.Input>
		<Combobox.Content bind:ref={list} aria-label="City suggestions" {side} sideOffset={LIST_GAP}>
			{#key round}
				{#each places.items as place (place.label)}
					<Combobox.Item value={place.label} label={place.label}>{place.label}</Combobox.Item>
				{/each}
			{/key}
		</Combobox.Content>
	</Combobox.Root>
	{#if error}
		<FieldError id={a11y.errorId}>{error}</FieldError>
	{/if}
	{#if note}
		<p aria-hidden="true" class="text-sm text-muted">{note}</p>
	{/if}
	<!-- Always there, so a screen reader hears the message when it appears. -->
	<div role="status" aria-live="polite" class="sr-only">{note}</div>
</Field>
