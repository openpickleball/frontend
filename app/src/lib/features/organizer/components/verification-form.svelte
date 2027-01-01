<script lang="ts">
	import { onDestroy, onMount, tick } from 'svelte';
	import { resolve } from '$app/paths';
	import CircleAlertIcon from '@lucide/svelte/icons/circle-alert';
	import { ROUTES } from '#lib/domain/index.js';
	import { Alert, AlertDescription, AlertTitle } from '#lib/ui/alert/index.js';
	import { Button } from '#lib/ui/button/index.js';
	import {
		Field,
		FieldDescription,
		FieldError,
		FieldLabel,
		FieldLegend,
		FieldSet,
		TextField,
		fieldA11y
	} from '#lib/ui/field/index.js';
	import { Input } from '#lib/ui/input/index.js';
	import { sectionClass } from '#lib/ui/section/index.js';
	import { Spinner } from '#lib/ui/spinner/index.js';
	import { TWO_FACTOR_LINK } from '../copy.js';
	import {
		ADD_CLUB,
		ADD_LINK,
		ANSWER_INTRO,
		ATTESTATIONS,
		CANCEL,
		CLUBS_TITLE,
		CLUB_CODE_LABEL,
		CONFIRM_TITLE,
		COUNTS_HINT,
		ELSE_TITLE,
		EVENTS_MONTH_LABEL,
		EVENTS_TITLE,
		FIND_TITLE,
		LINKS_HINT,
		LINKS_LABEL,
		MATCHES_MONTH_LABEL,
		MAX_LINKS,
		METHODS,
		METHOD_LABEL,
		NOTE_LABEL,
		NO_CLUB_TITLE,
		NOTE_MAX,
		PLATFORM_LABEL,
		PLATFORM_MAX,
		REMOVE,
		SEND_ANSWER,
		SEND_FOR_REVIEW,
		SEND_NOTE,
		SEE_THE_REQUEST,
		WEBSITE_HINT,
		WEBSITE_LABEL,
		applyIntro,
		clubsText,
		linkLabel,
		noClubText,
		noteCount,
		removeClubLabel,
		removeLinkLabel
	} from '../verification-copy.js';
	import {
		VERIFICATION_IDS as IDS,
		VerificationForm,
		type VerificationMode,
		type VerificationOutcome
	} from '../verification-form.svelte.js';
	import type { VerificationFields } from '../services.js';

	/**
	 * The verification form, for applying and for answering a moderator's question. Display only:
	 * the backend checks every field and decides who may send. An answer sends the whole form
	 * again, so it starts from the request's form (`from`).
	 */
	let {
		organizer,
		name,
		mode,
		from,
		onsent,
		oncancel,
		onseerequest
	}: {
		organizer: string;
		name: string;
		mode: VerificationMode;
		/** Answering only: the form as the request holds it. */
		from?: VerificationFields;
		/** The form was sent. For an answer, the request as the backend shows it. */
		onsent: (outcome: Extract<VerificationOutcome, { kind: 'sent' }>) => void;
		/** Answering only: back to the request. */
		oncancel?: () => void;
		/** The "See the request" link inside a 409. */
		onseerequest: () => void;
	} = $props();

	// The page mounts this form for one organizer and mode, so both are fixed for the form's life.
	const form = new VerificationForm(
		(() => organizer)(),
		(() => name)(),
		(() => mode)(),
		(() => from)()
	);
	onMount(() => void form.nameClubs());
	onDestroy(() => form.dispose());
	const sendLabel = $derived(mode === 'apply' ? SEND_FOR_REVIEW : SEND_ANSWER);
	const methodA11y = $derived(fieldA11y({ id: IDS.method, error: form.errors.submission_method }));
	const attestA11y = $derived(fieldA11y({ id: IDS.attests, error: form.errors.attests }));
	const noteA11y = $derived(
		fieldA11y({
			id: IDS.note,
			error: form.errors.note,
			hint: true,
			keepHint: true
		})
	);
	const linksError = $derived(form.errors.event_links);

	async function focusFirst() {
		await tick();
		const id = form.firstErrorId();
		if (!id) return;
		const element = document.getElementById(id);
		// A radio group takes focus on its chosen radio, or the first one.
		const radio =
			element?.querySelector<HTMLElement>('input[type="radio"]:checked') ??
			element?.querySelector<HTMLElement>('input[type="radio"]');
		(radio ?? element)?.focus();
	}

	async function submit(event: SubmitEvent) {
		event.preventDefault();
		const outcome = await form.submit();
		if (outcome.kind === 'sent') return onsent(outcome);
		if (outcome.kind === 'invalid' || outcome.kind === 'failed') await focusFirst();
		if (outcome.kind === 'no-club') {
			await tick();
			document.getElementById(IDS.noClub)?.focus();
		}
	}

	async function addClub(event: Event) {
		event.preventDefault();
		await form.addClub();
		await tick();
		if (form.clubError) document.getElementById(IDS.club)?.focus();
	}

	function onclubkey(event: KeyboardEvent) {
		// Enter in the club field adds the club, it doesn't send the whole form.
		if (event.key === 'Enter') void addClub(event);
	}
</script>

{#if mode === 'apply'}
	<div class="mt-4 grid max-w-md gap-2 text-base wrap-anywhere text-muted">
		{#each applyIntro(name) as paragraph (paragraph)}
			<p>{paragraph}</p>
		{/each}
	</div>
{:else}
	<p class="mt-4 max-w-md text-base text-muted">{ANSWER_INTRO}</p>
{/if}

<form method="post" onsubmit={submit} novalidate class="grid">
	<FieldSet class={sectionClass}>
		<FieldLegend>{FIND_TITLE}</FieldLegend>
		<div class="mt-2 grid max-w-md gap-4">
			<TextField
				id={IDS.website}
				name="website"
				type="text"
				inputmode="url"
				autocomplete="url"
				label={WEBSITE_LABEL}
				bind:value={form.website}
				error={form.errors.website}
				hint={WEBSITE_HINT}
			/>
			<FieldSet>
				<FieldLegend variant="label">{LINKS_LABEL}</FieldLegend>
				<FieldDescription>{LINKS_HINT}</FieldDescription>
				<div class="grid gap-2">
					{#each form.links, index (index)}
						{const a11y = $derived(
							fieldA11y({
								id: `${IDS.links}-${index}`,
								error: form.errors[`event_links.${index}`] ?? (index === 0 ? linksError : '')
							})
						)}
						<div class="grid gap-2">
							<div class="flex items-center gap-2">
								<Input
									id={`${IDS.links}-${index}`}
									type="text"
									inputmode="url"
									autocomplete="off"
									aria-label={linkLabel(index + 1)}
									bind:value={form.links[index]}
									{...a11y.attrs}
								/>
								{#if form.links.length > 1}
									<Button
										type="button"
										variant="ghost"
										size="sm"
										aria-label={removeLinkLabel(index + 1)}
										onclick={() => form.removeLink(index)}
									>
										{REMOVE}
									</Button>
								{/if}
							</div>
							{#if form.errors[`event_links.${index}`] ?? (index === 0 ? linksError : '')}
								<FieldError id={a11y.errorId}>
									{form.errors[`event_links.${index}`] ?? linksError}
								</FieldError>
							{/if}
						</div>
					{/each}
				</div>
				{#if form.links.length < MAX_LINKS}
					<div>
						<Button type="button" variant="outline" size="sm" onclick={() => form.addLink()}>
							{ADD_LINK}
						</Button>
					</div>
				{/if}
			</FieldSet>
		</div>
	</FieldSet>

	<FieldSet class={sectionClass}>
		<FieldLegend>{EVENTS_TITLE}</FieldLegend>
		<div class="mt-2 grid max-w-md gap-4">
			<!-- One under the other at large text, where an error is wider than half a phone. -->
			<div class="@container">
				<div class="grid gap-4 @3xs:grid-cols-2">
					<TextField
						id={IDS.events}
						name="events_per_month"
						type="text"
						inputmode="numeric"
						autocomplete="off"
						label={EVENTS_MONTH_LABEL}
						bind:value={form.eventsPerMonth}
						error={form.errors.events_per_month}
					/>
					<TextField
						id={IDS.matches}
						name="matches_per_month"
						type="text"
						inputmode="numeric"
						autocomplete="off"
						label={MATCHES_MONTH_LABEL}
						bind:value={form.matchesPerMonth}
						error={form.errors.matches_per_month}
					/>
				</div>
			</div>
			{#if !form.errors.events_per_month && !form.errors.matches_per_month}
				<FieldDescription class="-mt-2">{COUNTS_HINT}</FieldDescription>
			{/if}

			<div
				id={IDS.method}
				role="radiogroup"
				aria-labelledby="{IDS.method}-label"
				{...methodA11y.attrs}
				class="grid gap-1"
			>
				<div id="{IDS.method}-label" class="text-base font-semibold text-secondary">
					{METHOD_LABEL}
				</div>
				{#each METHODS as method (method.value)}
					<label class="flex min-h-11 items-center gap-3 text-secondary">
						<input
							type="radio"
							name="submission_method"
							value={method.value}
							bind:group={form.method}
							class="size-5 shrink-0 accent-secondary"
						/>
						<span>{method.label}</span>
					</label>
				{/each}
				{#if form.errors.submission_method}
					<FieldError id={methodA11y.errorId}>{form.errors.submission_method}</FieldError>
				{/if}
			</div>
			{#if form.method === 'platform'}
				<TextField
					id={IDS.platform}
					name="platform_name"
					autocomplete="off"
					maxlength={PLATFORM_MAX}
					label={PLATFORM_LABEL}
					bind:value={form.platformName}
					error={form.errors.platform_name}
				/>
			{/if}
		</div>
	</FieldSet>

	<FieldSet class={sectionClass}>
		<FieldLegend>{CLUBS_TITLE}</FieldLegend>
		<p class="mt-2 max-w-md text-base wrap-anywhere text-muted">{clubsText(name)}</p>
		<div class="grid max-w-md grid-cols-1 gap-4">
			{#if form.clubs.length > 0}
				<ul class="grid grid-cols-1 border-y border-line" aria-label={CLUBS_TITLE}>
					{#each form.clubs as club (club.club)}
						<li
							class="flex items-center justify-between gap-3 border-t border-line py-3 first:border-t-0"
						>
							<div class="grid min-w-0 wrap-anywhere">
								<span class="text-base font-semibold text-secondary">{club.name || club.club}</span>
								{#if club.name}
									<span class="text-sm text-muted">
										{club.club}{club.city ? ` · ${club.city}` : ''}
									</span>
								{/if}
							</div>
							<Button
								type="button"
								variant="ghost"
								size="sm"
								aria-label={removeClubLabel(club.name || club.club)}
								onclick={() => form.removeClub(club.club)}
							>
								{REMOVE}
							</Button>
						</li>
					{/each}
				</ul>
			{/if}
			<Field>
				<FieldLabel for={IDS.club}>{CLUB_CODE_LABEL}</FieldLabel>
				<div class="flex items-start gap-2">
					<Input
						id={IDS.club}
						type="text"
						autocomplete="off"
						autocapitalize="characters"
						spellcheck={false}
						bind:value={form.clubCode}
						onkeydown={onclubkey}
						aria-invalid={form.clubError ? 'true' : undefined}
						aria-describedby={form.clubError ? `${IDS.club}-error` : undefined}
					/>
					<Button
						type="button"
						variant="outline"
						aria-disabled={form.addingClub}
						aria-busy={form.addingClub}
						onclick={addClub}
					>
						{#if form.addingClub}<Spinner />{/if}
						{ADD_CLUB}
					</Button>
				</div>
				{#if form.clubError}
					<FieldError id="{IDS.club}-error">{form.clubError}</FieldError>
				{/if}
			</Field>
		</div>
	</FieldSet>

	<FieldSet class={sectionClass}>
		<FieldLegend>{ELSE_TITLE}</FieldLegend>
		<div class="mt-2 grid max-w-md gap-2">
			<Field>
				<FieldLabel for={IDS.note}>{NOTE_LABEL}</FieldLabel>
				<textarea
					id={IDS.note}
					name="note"
					rows="4"
					maxlength={NOTE_MAX}
					bind:value={form.note}
					aria-invalid={noteA11y.attrs['aria-invalid']}
					aria-describedby="{IDS.note}-count"
					class="w-full min-w-0 rounded-xl border border-field bg-surface px-5 py-3 text-base text-secondary transition-colors hover:border-muted aria-invalid:border-danger aria-invalid:ring-1 aria-invalid:ring-danger aria-invalid:ring-inset"
				></textarea>
				<FieldDescription id="{IDS.note}-count">{noteCount(form.note.length)}</FieldDescription>
				{#if form.errors.note}
					<FieldError id={noteA11y.errorId}>{form.errors.note}</FieldError>
				{/if}
			</Field>
		</div>
	</FieldSet>

	<FieldSet class={sectionClass}>
		<FieldLegend>{CONFIRM_TITLE}</FieldLegend>
		<div
			id={IDS.attests}
			tabindex="-1"
			class="mt-2 grid max-w-md gap-1 outline-none"
			{...attestA11y.attrs}
		>
			{#each ATTESTATIONS as attest (attest.field)}
				<label class="flex min-h-11 items-start gap-3 py-2 text-secondary">
					<input
						type="checkbox"
						name={attest.field}
						bind:checked={form.attests[attest.field]}
						class="mt-0.5 size-5 shrink-0 accent-secondary"
					/>
					<span>{attest.label}</span>
				</label>
			{/each}
			{#if form.errors.attests}
				<FieldError id={attestA11y.errorId}>{form.errors.attests}</FieldError>
			{/if}
		</div>
	</FieldSet>

	<div class="mt-8 grid max-w-md gap-8">
		{#if form.formError}
			<Alert variant="destructive" id={IDS.problem} tabindex={-1} class="outline-none">
				<CircleAlertIcon aria-hidden="true" />
				<AlertTitle>{form.formError.message}</AlertTitle>
				{#if form.formError.description || form.formError.link}
					<AlertDescription>
						{#if form.formError.description}{form.formError.description}
						{/if}
						{#if form.formError.link === 'request'}
							<Button type="button" variant="link" size="inline" onclick={onseerequest}>
								{SEE_THE_REQUEST}
							</Button>
						{:else if form.formError.link === 'two-factor'}
							<Button variant="link" size="inline" href={resolve(ROUTES.twoFactor)}>
								{TWO_FACTOR_LINK}
							</Button>
						{/if}
					</AlertDescription>
				{/if}
			</Alert>
		{/if}

		{#if form.warnedNoClub && form.clubs.length === 0}
			<div class="@container">
				<Alert id={IDS.noClub} tabindex={-1} class="border-warning outline-none">
					<CircleAlertIcon aria-hidden="true" />
					<AlertTitle>{NO_CLUB_TITLE}</AlertTitle>
					<AlertDescription class="wrap-anywhere">{noClubText(name, sendLabel)}</AlertDescription>
				</Alert>
			</div>
		{/if}

		<div class="grid gap-4">
			<div class="flex flex-wrap gap-3">
				<Button type="submit" aria-disabled={form.submitting} aria-busy={form.submitting}>
					{#if form.submitting}<Spinner />{/if}
					{sendLabel}
				</Button>
				{#if mode === 'answer'}
					<Button type="button" variant="outline" onclick={oncancel}>{CANCEL}</Button>
				{/if}
			</div>
			<p class="text-base text-muted">{SEND_NOTE}</p>
		</div>
	</div>
</form>
