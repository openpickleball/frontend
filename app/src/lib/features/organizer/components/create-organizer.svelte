<script lang="ts">
	import { tick } from 'svelte';
	import { toast } from 'svelte-sonner';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import CircleAlertIcon from '@lucide/svelte/icons/circle-alert';
	import { Alert, AlertTitle } from '#lib/ui/alert/index.js';
	import { Button } from '#lib/ui/button/index.js';
	import { TextField } from '#lib/ui/field/index.js';
	import { Spinner } from '#lib/ui/spinner/index.js';
	import {
		CREATE_ORGANIZER,
		CREATE_ORGANIZER_NOTES,
		ORGANIZER_CREATED,
		ORGANIZER_NAME_HINT,
		ORGANIZER_NAME_LABEL,
		ORGANIZER_NAME_MAX
	} from '../copy.js';
	import { CreateOrganizerForm } from '../create-organizer-form.svelte.js';

	const form = new CreateOrganizerForm();
	const NAME_ID = 'organizer-name';
	const PROBLEM_ID = 'create-organizer-problem';

	async function submit(event: SubmitEvent) {
		event.preventDefault();
		const outcome = await form.submit();
		if (outcome.kind === 'created') {
			toast(ORGANIZER_CREATED, { description: outcome.organizer.name });
			// The new organizer is unverified: the next step is its application.
			await goto(resolve('/organizer/verification/[code]', { code: outcome.organizer.organizer }));
			return;
		}
		if (outcome.kind !== 'invalid' && outcome.kind !== 'failed') return;
		// Focus what needs fixing: the name field, or the form's message.
		await tick();
		document.getElementById(form.nameError ? NAME_ID : PROBLEM_ID)?.focus();
	}
</script>

<div class="mt-4 grid max-w-md gap-2 text-base text-muted">
	{#each CREATE_ORGANIZER_NOTES as note (note)}
		<p>{note}</p>
	{/each}
</div>

<form method="post" onsubmit={submit} novalidate class="mt-8 grid max-w-md gap-8">
	<TextField
		id={NAME_ID}
		name="name"
		label={ORGANIZER_NAME_LABEL}
		autocomplete="organization"
		maxlength={ORGANIZER_NAME_MAX}
		required
		bind:value={form.name}
		error={form.nameError}
		hint={ORGANIZER_NAME_HINT}
	/>

	{#if form.formError}
		<Alert variant="destructive" id={PROBLEM_ID} tabindex={-1} class="outline-none">
			<CircleAlertIcon aria-hidden="true" />
			<AlertTitle>{form.formError}</AlertTitle>
		</Alert>
	{/if}

	<div class="@container">
		<Button type="submit" aria-disabled={form.submitting} aria-busy={form.submitting}>
			{#if form.submitting}<Spinner />{/if}
			{CREATE_ORGANIZER}
		</Button>
	</div>
</form>
