<script lang="ts">
	import { onDestroy } from 'svelte';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import ChevronDownIcon from '@lucide/svelte/icons/chevron-down';
	import CircleAlertIcon from '@lucide/svelte/icons/circle-alert';
	import {
		GAME_TARGETS,
		RESULTS_LOCATION_MAX,
		ROUTES,
		type GameTarget,
		type OrganizerEvent
	} from '#lib/domain/index.js';
	import { Alert, AlertDescription, AlertTitle } from '#lib/ui/alert/index.js';
	import { Button } from '#lib/ui/button/index.js';
	import {
		Field,
		FieldDescription,
		FieldError,
		FieldLabel,
		TextField,
		fieldA11y
	} from '#lib/ui/field/index.js';
	import { Input } from '#lib/ui/input/index.js';
	import { NEW_TAB } from '#lib/ui/legal.js';
	import { Segmented } from '#lib/ui/segmented/index.js';
	import { Spinner } from '#lib/ui/spinner/index.js';
	import {
		BACK_TO_ORGANIZE,
		CSV_FORMAT_LINK,
		CSV_FORMAT_URL,
		CSV_TEMPLATE_LINK,
		CSV_TEMPLATE_URL,
		FILE_HINT,
		FILE_LABEL,
		GAME_TARGET_HINT,
		GAME_TARGET_LABEL,
		LOCATION_HINT,
		LOCATION_LABEL,
		TWO_FACTOR_LINK,
		SAME_DAY_NOTES,
		SAME_DAY_REPORT_INTRO,
		SAME_DAY_REPORT_NOTES,
		SAME_DAY_TITLE,
		UPLOAD_NOTES,
		UPLOAD_RESULTS
	} from '../copy.js';
	import { UploadForm } from '../upload-form.svelte.js';

	/**
	 * The upload form for one Event. It says first what an upload records, checks the file before
	 * sending it, and goes to the report once the backend took it. Display only: the backend
	 * decides who may upload and checks every row.
	 */
	let { event }: { event: OrganizerEvent } = $props();

	// The Event page mounts this form for one Event, so its code is fixed for the form's life.
	const form = new UploadForm((() => event.code)());
	const id = UploadForm.fieldId;
	const fileA11y = $derived(
		fieldA11y({ id: id('file'), error: form.errors.file, hint: FILE_HINT })
	);
	const targetA11y = $derived(
		fieldA11y({ id: id('game_target'), error: form.errors.game_target, hint: GAME_TARGET_HINT })
	);
	const targets = GAME_TARGETS.map((target) => ({ value: String(target), label: String(target) }));
	let target = $state(String(form.gameTarget));
	$effect(() => {
		form.gameTarget = Number(target) as GameTarget;
	});

	let destroyed = false;
	onDestroy(() => (destroyed = true));
	// After an upload the form stays busy until the report opens: a second submit in between would
	// send a second file.
	let leaving = $state(false);
	const busy = $derived(form.submitting || leaving);

	function chose(changed: Event) {
		const input = changed.currentTarget as HTMLInputElement;
		form.file = input.files?.[0] ?? null;
	}

	async function submit(submitEvent: SubmitEvent) {
		submitEvent.preventDefault();
		if (leaving) return;
		const outcome = await form.submit();
		if (destroyed) return;
		const code =
			outcome.kind === 'uploaded'
				? outcome.file.code
				: outcome.kind === 'accepted'
					? outcome.code
					: null;
		if (!code) return;
		leaving = true;
		try {
			await goto(resolve('/organizer/results-files/[code]', { code }));
		} finally {
			leaving = false;
		}
	}
</script>

<form method="post" onsubmit={submit} novalidate class="grid gap-8">
	<div class="grid max-w-md gap-2 text-base text-muted">
		{#each UPLOAD_NOTES as note (note)}
			<p>{note}</p>
		{/each}
		<ul class="grid gap-1">
			<!-- eslint-disable svelte/no-navigation-without-resolve -- the partner docs site, not in the app -->
			<li>
				<a
					href={CSV_FORMAT_URL}
					target="_blank"
					rel="noopener"
					class="text-secondary underline underline-offset-4 hover:text-muted"
				>
					{CSV_FORMAT_LINK}<span class="sr-only">{NEW_TAB}</span>
				</a>
			</li>
			<li>
				<a
					href={CSV_TEMPLATE_URL}
					target="_blank"
					rel="noopener"
					class="text-secondary underline underline-offset-4 hover:text-muted"
				>
					{CSV_TEMPLATE_LINK}<span class="sr-only">{NEW_TAB}</span>
				</a>
			</li>
			<!-- eslint-enable svelte/no-navigation-without-resolve -->
		</ul>
		<details class="group/same-day">
			<summary
				class="flex min-h-11 cursor-pointer list-none items-center gap-2 font-semibold text-secondary [&::-webkit-details-marker]:hidden"
			>
				<ChevronDownIcon
					class="size-5 shrink-0 text-muted transition-transform group-open/same-day:rotate-180 motion-reduce:transition-none"
					aria-hidden="true"
				/>
				{SAME_DAY_TITLE}
			</summary>
			<div class="mt-2 grid gap-2">
				{#each SAME_DAY_NOTES as note (note)}
					<p>{note}</p>
				{/each}
				<p>{SAME_DAY_REPORT_INTRO}</p>
				<ul class="grid list-disc gap-1 pl-4">
					{#each SAME_DAY_REPORT_NOTES as note (note)}
						<li>{note}</li>
					{/each}
				</ul>
			</div>
		</details>
	</div>

	<div class="grid max-w-md gap-4">
		<Field>
			<FieldLabel for={id('file')}>{FILE_LABEL}</FieldLabel>
			<Input
				id={id('file')}
				type="file"
				name="file"
				accept=".csv,text/csv"
				required
				onchange={chose}
				class="h-auto py-3"
				{...fileA11y.attrs}
			/>
			{#if form.errors.file}
				<FieldError id={fileA11y.errorId}>{form.errors.file}</FieldError>
			{:else}
				<FieldDescription id={fileA11y.hintId}>{FILE_HINT}</FieldDescription>
			{/if}
		</Field>

		<div class="grid gap-2">
			<Segmented
				id={id('game_target')}
				name="game_target"
				label={GAME_TARGET_LABEL}
				options={targets}
				bind:value={target}
				{...targetA11y.attrs}
			/>
			{#if form.errors.game_target}
				<FieldError id={targetA11y.errorId}>{form.errors.game_target}</FieldError>
			{:else}
				<FieldDescription id={targetA11y.hintId}>{GAME_TARGET_HINT}</FieldDescription>
			{/if}
		</div>

		<TextField
			id={id('location')}
			name="location"
			label={LOCATION_LABEL}
			autocomplete="off"
			maxlength={RESULTS_LOCATION_MAX}
			bind:value={form.location}
			error={form.errors.location}
			hint={LOCATION_HINT}
		/>
	</div>

	{#if form.formError}
		<Alert variant="destructive" id="upload-problem" tabindex={-1} class="max-w-md outline-none">
			<CircleAlertIcon aria-hidden="true" />
			<AlertTitle>{form.formError.message}</AlertTitle>
			{#if form.formError.twoFactorLink}
				<AlertDescription>
					<Button variant="link" size="inline" href={resolve(ROUTES.twoFactor)}>
						{TWO_FACTOR_LINK}
					</Button>
				</AlertDescription>
			{/if}
		</Alert>
	{/if}

	<div>
		{#if form.received || form.windowClosed}
			<!-- The file was taken, or the Event takes no more: the way back, not another upload. -->
			<Button
				href={resolve(ROUTES.organizer)}
				variant="outline"
				class="max-w-full whitespace-normal"
			>
				{BACK_TO_ORGANIZE}
			</Button>
		{:else}
			<Button
				type="submit"
				class="max-w-full whitespace-normal"
				aria-disabled={busy}
				aria-busy={busy}
			>
				{#if busy}<Spinner />{/if}
				{UPLOAD_RESULTS}
			</Button>
		{/if}
	</div>
</form>
