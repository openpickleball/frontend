<script lang="ts">
	import { onDestroy, tick, type Snippet } from 'svelte';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import {
		GAME_TARGETS,
		RESULTS_LOCATION_MAX,
		ROUTES,
		type GameTarget,
		type OrganizerEvent
	} from '#lib/domain/index.js';
	import { WinByAndCap } from '#lib/features/record-match/index.js';
	import { Button } from '#lib/ui/button/index.js';
	import { Disclosure } from '#lib/ui/disclosure/index.js';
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
	import { Section } from '#lib/ui/section/index.js';
	import { Segmented } from '#lib/ui/segmented/index.js';
	import { Spinner } from '#lib/ui/spinner/index.js';
	import {
		BACK_TO_ORGANIZE,
		CSV_FORMAT_LINK,
		CSV_FORMAT_URL,
		CSV_TEMPLATE_LINK,
		CSV_TEMPLATE_URL,
		DUPLICATES_TITLE,
		DUPLICATE_NOTES,
		FILE_HINT,
		FILE_LABEL,
		GAME_TARGET_HINT,
		GAME_TARGET_LABEL,
		LOCATION_HINT,
		LOCATION_LABEL,
		SAME_DAY_NOTES,
		SAME_DAY_REPORT_INTRO,
		SAME_DAY_REPORT_NOTES,
		SAME_DAY_TITLE,
		UPLOAD_ANCHOR,
		UPLOAD_KEY_RULES,
		UPLOAD_RESULTS,
		WIN_BY_AND_CAP_NOTE
	} from '../copy.js';
	import { CHECK_FILE, CHECK_FIRST } from '../review-copy.js';
	import { keepPlace } from '../keep-place.js';
	import { UploadForm } from '../upload-form.svelte.js';
	import UploadProblem from './upload-problem.svelte';
	import UploadReview from './upload-review.svelte';

	/**
	 * The upload form for one Event, a section of its page. It has the backend check the file. The
	 * review of its matches then takes the form's place, and Record there goes to the
	 * report once the backend took the file. Display only: the backend decides who may upload and
	 * checks every row, at the recording too.
	 *
	 * `above` and `below` are the page's other sections. The form draws them, because they have to go
	 * in the same update as the review comes: it scrolls to its own start then. They are made again
	 * after the review, so they are fresh. `above` can grow while it loads, so the section keeps its
	 * place on the screen (`keepPlace`).
	 */
	let {
		event,
		above,
		below,
		section = $bindable(null)
	}: {
		event: OrganizerEvent;
		above?: Snippet;
		below?: Snippet;
		/** The form's section, or null while the review shows. */
		section?: HTMLElement | null;
	} = $props();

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

	onDestroy(() => form.leave());
	// After a recording the review stays busy until the report opens.
	let leaving = $state(false);

	let box = $state<HTMLInputElement | null>(null);
	/**
	 * The box decides which file is chosen. A file that was fixed on disk and chosen again at the
	 * same path is a new file in the box, but Chromium fires `cancel` then and no `change`. So the
	 * form reads the box on both, and at the press.
	 */
	function readBox() {
		form.file = box?.files?.[0] ?? null;
	}

	function check(submitEvent: SubmitEvent) {
		submitEvent.preventDefault();
		readBox();
		void form.check();
	}

	async function record() {
		if (leaving) return;
		const outcome = await form.record();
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
			// Still here when the report didn't open. The file is recorded, so the review is over, and
			// the Event page's Uploads has the report.
			form.cancel();
		}
	}

	async function cancel() {
		if (leaving || !form.cancel()) return;
		await tick();
		// WebKit scrolls some time after a focus, which `keepPlace` would take for the organizer's own.
		const field = document.getElementById(id('file'));
		field?.scrollIntoView({ block: 'nearest' });
		field?.focus({ preventScroll: true });
	}
</script>

{#if form.review}
	<UploadReview
		review={form.review}
		problem={form.formError}
		busy={form.recording || leaving}
		closed={form.received || form.windowClosed}
		unsure={form.unsure}
		onrecord={record}
		oncancel={cancel}
	/>
{:else}
	{@render above?.()}
	<Section
		title={UPLOAD_RESULTS}
		id={UPLOAD_ANCHOR}
		tabindex={-1}
		bind:ref={section}
		class="outline-none"
		{@attach keepPlace}
	>
		<form method="post" onsubmit={check} novalidate class="grid gap-8">
			<div class="grid max-w-md gap-4">
				<p class="text-base text-muted">{CHECK_FIRST}</p>
				<Field>
					<FieldLabel for={id('file')}>{FILE_LABEL}</FieldLabel>
					<Input
						id={id('file')}
						type="file"
						name="file"
						accept=".csv,text/csv"
						required
						bind:ref={box}
						onchange={readBox}
						oncancel={readBox}
						class="h-auto py-3"
						{...fileA11y.attrs}
					/>
					{#if form.errors.file}
						<FieldError id={fileA11y.errorId}>{form.errors.file}</FieldError>
					{:else}
						<FieldDescription id={fileA11y.hintId}>{FILE_HINT}</FieldDescription>
					{/if}
				</Field>
			</div>

			<div class="grid max-w-md gap-4 text-base text-muted">
				<ul class="grid list-disc gap-1 pl-4">
					{#each UPLOAD_KEY_RULES as rule (rule)}
						<li>{rule}</li>
					{/each}
				</ul>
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
				<div class="grid gap-4">
					<Disclosure title={DUPLICATES_TITLE}>
						{#each DUPLICATE_NOTES as note (note)}
							<p>{note}</p>
						{/each}
					</Disclosure>
					<Disclosure title={SAME_DAY_TITLE}>
						{#each SAME_DAY_NOTES as note (note)}
							<p>{note}</p>
						{/each}
						<p>{SAME_DAY_REPORT_INTRO}</p>
						<ul class="grid list-disc gap-1 pl-4">
							{#each SAME_DAY_REPORT_NOTES as note (note)}
								<li>{note}</li>
							{/each}
						</ul>
					</Disclosure>
				</div>
			</div>

			<div class="grid max-w-md gap-4">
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

				<WinByAndCap
					id="upload-win-by-and-cap"
					winById={id('win_by')}
					scoreCapId={id('score_cap')}
					bind:winBy={form.winBy}
					bind:scoreCap={form.scoreCap}
					winByError={form.winByError}
					scoreCapError={form.scoreCapError}
					note={WIN_BY_AND_CAP_NOTE}
				/>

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

			{#if form.formError}<UploadProblem problem={form.formError} />{/if}

			<div>
				{#if form.windowClosed}
					<!-- The Event takes no more files: the way back, not another upload. -->
					<Button href={resolve(ROUTES.organizer)} variant="outline">
						{BACK_TO_ORGANIZE}
					</Button>
				{:else}
					<Button type="submit" aria-disabled={form.checking} aria-busy={form.checking}>
						{#if form.checking}<Spinner />{/if}
						{CHECK_FILE}
					</Button>
				{/if}
			</div>
		</form>
	</Section>
	{@render below?.()}
{/if}
