<script lang="ts" module>
	import type { Slot } from '#lib/features/record-match/index.js';

	/** One box to pick a player in. */
	export type Place = {
		id: string;
		label: string;
		slot: Slot;
		/** Under the box when it is empty after a press. */
		pick: string;
	};
	export type PlaceGroup = {
		id: string;
		/** The team's name. Left out when the players aren't in teams yet. */
		title?: string;
		places: readonly Place[];
	};
</script>

<script lang="ts">
	import { tick, untrack } from 'svelte';
	import type { PlayerCode } from '#lib/domain/index.js';
	import type { SearchFn } from '#lib/features/find-players/index.js';
	import { PlayerSlot, type RecordForm } from '#lib/features/record-match/index.js';
	import { Button } from '#lib/ui/button/index.js';
	import { FieldLegend, FieldSet } from '#lib/ui/field/index.js';
	import { sectionClass } from '#lib/ui/section/index.js';
	import { Spinner } from '#lib/ui/spinner/index.js';
	import { cn } from '#lib/ui/utils.js';
	import { FORM_TITLE, LABELS, TWICE } from './copy.js';
	import { show } from './show.js';

	/**
	 * Who plays: you, in the first group, and a box for each other player. A press checks every box.
	 * It goes to the first one that is wrong, or calls `onask` with focus on the button.
	 */
	let {
		own,
		form,
		groups,
		intro,
		button,
		checking,
		search,
		onask
	}: {
		own: PlayerCode;
		/** Holds the slots. The caller makes it, and stops its lookups. */
		form: RecordForm;
		groups: readonly PlaceGroup[];
		/** A line under the title. */
		intro?: string;
		/** The button's label. */
		button: string;
		/** An answer is on its way: a press does nothing. */
		checking: boolean;
		search: SearchFn;
		onask: () => void;
	} = $props();

	const places = $derived(groups.flatMap((group) => group.places));

	/** Set by a press with something missing. Empty boxes are no error before that. */
	let pressed = $state(false);
	$effect.pre(() => {
		void form.format;
		untrack(() => (pressed = false));
	});

	/** What is wrong with a slot. A partner kept from doubles can be picked again in singles. */
	function errorOf(place: Place): string {
		if (place.slot.error) return place.slot.error;
		if (!pressed) return '';
		if (!place.slot.code) return place.pick;
		const before = places.slice(0, places.indexOf(place));
		return before.some((other) => other.slot.code === place.slot.code) ? TWICE : '';
	}

	/**
	 * A box that loses focus shows its error, which would move the button away before the pointer
	 * comes up, and the press would be lost. So a press leaves focus where it is, and `onsubmit`
	 * checks every box.
	 */
	function keepFocus(event: MouseEvent) {
		event.preventDefault();
	}

	async function onsubmit(event: SubmitEvent) {
		event.preventDefault();
		// The button is aria-disabled while it waits, so a press can still land here.
		if (checking) return;
		for (const { slot } of places) form.commit(slot);
		pressed = true;
		const wrong = places.find((place) => errorOf(place));
		if (wrong) {
			await tick();
			// The box or the chip's remove button, with its message, and its team's name when it fits.
			const control = document.getElementById(wrong.id);
			if (control)
				show(control, [control.closest('[role="group"]'), control.closest('[data-place]')]);
			return;
		}
		pressed = false;
		// A press leaves focus in the box it came from (`keepFocus`), which is a chip from now on.
		event.submitter?.focus({ preventScroll: true });
		onask();
	}

	let submit = $state<HTMLElement | null>(null);

	/** Focus the button, for a caller whose own button is about to go. */
	export function focusButton() {
		submit?.focus({ preventScroll: true });
	}

	const uid = $props.id();
</script>

{#snippet slotBox(place: Place)}
	<div data-place>
		<PlayerSlot
			id={place.id}
			label={place.label}
			code={place.slot.code}
			name={place.slot.name}
			notFound={place.slot.notFound}
			exclude={form.taken}
			{search}
			onpick={(hit) => form.choose(place.slot, hit)}
			bind:text={place.slot.text}
			error={errorOf(place)}
			oncommit={() => form.commit(place.slot)}
			onremove={() => form.remove(place.slot)}
		/>
	</div>
{/snippet}

<form {onsubmit} novalidate>
	<FieldSet class={cn(sectionClass, 'gap-8')}>
		<FieldLegend>{FORM_TITLE}</FieldLegend>
		{#if intro}
			<!-- 4 under the title, not the 8 between groups. -->
			<p class="-mt-4 max-w-md text-muted">{intro}</p>
		{/if}
		{#each groups as group, index (group.id)}
			<!-- Each group is a container, so its slots can tell large text from the room they have. -->
			<div
				class="@container grid gap-4"
				role={group.title ? 'group' : undefined}
				aria-labelledby={group.title ? `${uid}-${group.id}` : undefined}
			>
				{#if group.title}
					<h2 id="{uid}-{group.id}" class="text-base font-semibold text-secondary">
						{group.title}
					</h2>
				{/if}
				{#if index === 0}
					<PlayerSlot
						id="you"
						label={LABELS.you}
						code={own}
						locked
						oncommit={() => {}}
						onremove={() => {}}
					/>
				{/if}
				{#each group.places as place (place.id)}{@render slotBox(place)}{/each}
			</div>
		{/each}
		<!-- A container, so a label that wraps at large text gets the button's narrow shape. -->
		<div class="@container">
			<Button
				bind:ref={submit}
				type="submit"
				aria-disabled={checking}
				class="whitespace-normal"
				onmousedown={keepFocus}
			>
				{#if checking}<Spinner />{/if}
				{button}
			</Button>
		</div>
	</FieldSet>
</form>
