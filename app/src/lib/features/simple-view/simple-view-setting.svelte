<script lang="ts">
	import CircleCheckIcon from '@lucide/svelte/icons/circle-check';
	import { onMount, tick } from 'svelte';
	import { resolve } from '$app/paths';
	import { afterNavigate, beforeNavigate } from '$app/navigation';
	import { ROUTES } from '#lib/domain/index.js';
	import { Field, FieldDescription, FieldLabel } from '#lib/ui/field/index.js';
	import { Section } from '#lib/ui/section/index.js';
	import { Switch } from '#lib/ui/switch/index.js';
	import { simpleViewOffered } from './flag.js';
	import { simpleView } from './simple-view.svelte.js';

	let switchRef = $state<HTMLButtonElement | null>(null);

	// A function binding: the switch shows the stored choice, and each change goes through the store.
	function onchange(on: boolean) {
		void (on ? simpleView.turnOn() : turnOff());
	}

	// Turned off here: the layout changes around Settings and the content above the switch moves.
	// Focus goes to the switch once that settles, because a tap in Safari does not focus it.
	async function turnOff() {
		await simpleView.turnOff();
		await tick();
		switchRef?.focus();
	}

	// Turned off from another page: Settings opens with the note, and focus on the switch.
	onMount(() => {
		if (simpleView.offNote) switchRef?.focus();
	});
	// Turned on, then off again before `/simple-view` loaded (frontend#764): that load redirects
	// back to Settings, which is reused, and SvelteKit blurs the switch on the way. A redirect runs
	// no beforeNavigate, so the note is still set: focus goes back to the switch. An ordinary visit
	// has no note, and leaving clears it first, so neither moves focus.
	afterNavigate((navigation) => {
		if (simpleView.offNote && navigation.to?.url.pathname === resolve(ROUTES.settings)) {
			switchRef?.focus();
		}
	});
	// The note is for this visit to Settings only, so leaving clears it.
	beforeNavigate(() => {
		simpleView.offNote = false;
	});
</script>

<!-- Display (frontend#758): the Simple view switch. Nothing where Simple view is not offered. -->
{#if simpleViewOffered}
	<Section title="Display">
		<div class="grid gap-4">
			{#if simpleView.offNote}
				<p role="status" class="flex max-w-md items-start gap-2 font-semibold text-secondary">
					<CircleCheckIcon class="mt-0.5 size-5 shrink-0 text-confirmed" aria-hidden="true" />
					Simple view is off. You can turn it on again here.
				</p>
			{/if}
			<!-- The switch moves under the label when the label would be under 12rem (basis-48) beside it,
				as at 200% text on a phone, so nothing runs past the row (frontend#764). -->
			<div class="flex flex-wrap items-center justify-between gap-4 py-3">
				<Field class="max-w-md grow basis-48 gap-0.5">
					<FieldLabel for="simple-view" class="font-semibold">Simple view</FieldLabel>
					<FieldDescription id="simple-view-description">
						Bigger text and buttons, fewer choices on each screen.
					</FieldDescription>
				</Field>
				<Switch
					id="simple-view"
					bind:ref={switchRef}
					bind:checked={() => simpleView.active, onchange}
					aria-describedby="simple-view-description"
				/>
			</div>
		</div>
	</Section>
{/if}
