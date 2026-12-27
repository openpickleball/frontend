<script lang="ts">
	import { onDestroy, onMount, tick, untrack } from 'svelte';
	import CircleAlertIcon from '@lucide/svelte/icons/circle-alert';
	import {
		todayLocal,
		validateMatch,
		type FieldErrors,
		type GameTarget,
		type PlayerCode,
		type WinBy
	} from '#lib/domain/index.js';
	import { session, watchSameAccount } from '#lib/features/auth/index.js';
	import { deltaClass } from '#lib/features/players/index.js';
	import { GameRows, type RecordForm } from '#lib/features/record-match/index.js';
	import { Alert, AlertDescription, AlertTitle } from '#lib/ui/alert/index.js';
	import { Button } from '#lib/ui/button/index.js';
	import { DemonstrationBadge } from '#lib/ui/demonstration-badge/index.js';
	import { FieldLegend, FieldSet, SelectField } from '#lib/ui/field/index.js';
	import { LoadingState } from '#lib/ui/loading-state/index.js';
	import { Section, sectionClass } from '#lib/ui/section/index.js';
	import { Segmented } from '#lib/ui/segmented/index.js';
	import { Spinner } from '#lib/ui/spinner/index.js';
	import { cn } from '#lib/ui/utils.js';
	import {
		KIND_HINT,
		KIND_LABEL,
		KIND_LABELS,
		KIND_MISSING,
		KIND_NONE,
		SCORE_BUTTON,
		SCORE_CHECKING,
		SCORE_OFF,
		SCORE_TITLE,
		SCORE_WORDS,
		accountProblem,
		askedSentence,
		changeFigure,
		changeNote,
		changeSentence,
		changeTitle,
		scoreIntro,
		scoreProblem
	} from './copy.js';
	import { ScoreCheck, type ScoreDeps } from './score-change.svelte.js';
	import {
		fetchScoreChange,
		gameErrors,
		scoreAvailable,
		type ScoreChange,
		type ScoreKind,
		type ScoreQuestion
	} from './score-change.js';
	import type { ChanceFormat } from './services.js';
	import { show } from './show.js';

	/**
	 * Try a score: enter a finished score and the kind of match, press, and see what it would do to
	 * your own rating (frontend#806). Show it only beside a chance, so every player is picked and has
	 * a rating. It shows nothing while the backend has it turned off, or until that is known.
	 */
	let {
		own,
		form,
		format,
		kind = $bindable(),
		unrated,
		deps
	}: {
		/** Your own OPEN code. */
		own: PlayerCode;
		/** Who plays, and the score. The page's own, so the score stays when this goes. */
		form: RecordForm;
		format: ChanceFormat;
		/** The kind of match, empty until one is chosen. Never assumed. */
		kind: ScoreKind | '';
		/** Says which of these players have no rating, by code. */
		unrated: (codes: readonly string[]) => string;
		/** Stand-ins for tests. */
		deps?: ScoreDeps;
	} = $props();

	const { stillSameAccount } = watchSameAccount();
	// svelte-ignore state_referenced_locally
	const check = new ScoreCheck(
		own,
		deps ?? {
			fetch: (question) => fetchScoreChange(question),
			available: scoreAvailable,
			sameAccount: stillSameAccount
		}
	);
	onMount(() => void check.open());
	onDestroy(session.onLeaveSignedIn(() => check.stop()));
	onDestroy(() => {
		check.stop();
		// Back beside another chance, the score shows no error before a press.
		form.submitted = false;
	});

	/** Null until there is a kind and a finished score. */
	const question = $derived.by<ScoreQuestion | null>(() => {
		// The date is the form's, which this page doesn't ask for: today is always right.
		const match = validateMatch({ ...form.input, playedOn: todayLocal() });
		if (!kind || !match.ok) return null;
		const { teamA, teamB, gameTarget, winBy, bestOf, games } = match.value;
		return { format, team: teamA, opponents: teamB, kind, gameTarget, winBy, bestOf, games };
	});
	$effect(() => {
		const now = question;
		untrack(() => check.follow(now));
	});

	/** Set by a press with no kind chosen. */
	let pressed = $state(false);
	const kindError = $derived(pressed && !kind ? KIND_MISSING : '');
	/**
	 * The backend's refusal of the score, by its row. Never copied to the form: it belongs to the
	 * question it answered, so it goes with `check.error` when any part of that changes.
	 */
	const refused = $derived(
		check.error && !check.accountUnknown ? gameErrors(check.error, form.games.length) : null
	);
	/** What to show under the games. Of the form's own errors only those: it holds players and a date. */
	const errors = $derived.by<FieldErrors>(() => {
		const all = form.errors;
		const shown: FieldErrors = {};
		form.games.forEach((_, index) => {
			const key = `games.${index}`;
			// Games that don't finish the match are the last one's error.
			const own = all[key] ?? (index === form.games.length - 1 ? all.best_of : undefined);
			const found = own ?? refused?.[key];
			if (found) shown[key] = found;
		});
		return shown;
	});

	/** Goes to the first field that is wrong, with its label and message. */
	async function showWrong() {
		await tick();
		const game = form.games.findIndex((_, index) => errors[`games.${index}`]);
		const field = document.getElementById(kindError ? 'score-kind' : `game-${game}-a`);
		if (field) show(field, [field.closest('[data-slot="field"], [role="group"]')]);
	}

	// A field that loses focus to a press could move the button from under the pointer.
	function keepFocus(event: MouseEvent) {
		event.preventDefault();
	}

	let answerBox = $state<HTMLElement | null>(null);
	let offBox = $state<HTMLElement | null>(null);
	/** A press happened, so finding it turned off needs words. */
	let asked = $state(false);

	async function onsubmit(event: SubmitEvent) {
		event.preventDefault();
		// The button is aria-disabled while it waits, so a press can still land here.
		if (check.status === 'checking') return;
		pressed = true;
		form.submitted = true;
		if (!question || Object.keys(errors).length > 0) return showWrong();
		pressed = false;
		form.submitted = false;
		event.submitter?.focus({ preventScroll: true });
		asked = true;
		if (!(await check.ask(question))) return;
		if (refused) return showWrong();
		await tick();
		// The form and its button are gone once it is turned off.
		if (offBox) show(offBox, [offBox]);
		// Focus is on the button, and the answer can be under a phone's tab bar.
		answerBox?.scrollIntoView({ block: 'nearest' });
	}

	/** What a screen reader hears. */
	function spoken({ outcome, change, explanation, unrated: codes }: ScoreChange): string {
		if (outcome === 'unrated') return unrated(codes);
		const sentence = change === null ? '' : changeSentence(format, change);
		return [sentence, explanation].filter(Boolean).join(' ');
	}

	const kinds = Object.entries(KIND_LABELS).map(([value, label]) => ({ value, label }));
</script>

{#if check.status === 'off'}
	{#if asked}
		<p bind:this={offBox} tabindex="-1" class="mt-8 max-w-md text-muted outline-none">
			{SCORE_OFF}
		</p>
	{/if}
{:else if check.status !== 'opening'}
	<form {onsubmit} novalidate>
		<FieldSet class={cn(sectionClass, 'gap-8')}>
			<FieldLegend>{SCORE_TITLE}</FieldLegend>
			<!-- 4 under the title, not the 8 between groups. -->
			<p class="-mt-4 max-w-md text-muted">{scoreIntro(format)}</p>
			<div class="grid max-w-md grid-cols-1 gap-4">
				<SelectField
					id="score-kind"
					label={KIND_LABEL}
					placeholder={KIND_NONE}
					hint={KIND_HINT}
					options={kinds}
					error={kindError}
					bind:value={() => kind, (value) => (kind = value as ScoreKind | '')}
				/>
				<div class="flex min-w-0 flex-wrap items-start gap-x-6 gap-y-4">
					<Segmented
						name="score-target"
						label="Games to"
						options={[
							{ value: '11', label: '11' },
							{ value: '15', label: '15' },
							{ value: '21', label: '21' }
						]}
						bind:value={
							() => String(form.gameTarget),
							(value) => (form.gameTarget = Number(value) as GameTarget)
						}
					/>
					<Segmented
						name="score-win-by"
						label="Win by"
						options={[
							{ value: '2', label: '2' },
							{ value: '1', label: '1' }
						]}
						bind:value={() => String(form.winBy), (value) => (form.winBy = Number(value) as WinBy)}
					/>
				</div>
			</div>
			<div>
				<GameRows {form} {errors} words={SCORE_WORDS} />
			</div>
			<!-- A container, so a label that wraps at large text gets the button's narrow shape. -->
			<div class="@container">
				<Button
					type="submit"
					aria-disabled={check.status === 'checking'}
					class="whitespace-normal"
					onmousedown={keepFocus}
				>
					{#if check.status === 'checking'}<Spinner />{/if}
					{SCORE_BUTTON}
				</Button>
			</div>
		</FieldSet>
	</form>

	<!-- Always here, so a screen reader hears the answer come and go. -->
	<div class="sr-only" role="status" aria-live="polite" data-testid="score-status">
		{#if check.chance}{spoken(check.chance)}{/if}
	</div>

	{#if check.status === 'checking'}
		<LoadingState label={SCORE_CHECKING} class="mt-8" />
	{:else if check.error && !refused}
		{const problem = $derived(
			check.accountUnknown ? accountProblem(check.error) : scoreProblem(check.error)
		)}
		<!-- An alert puts its text under its icon with large text, in a container. -->
		<div class="@container mt-8" bind:this={answerBox}>
			<Alert variant="destructive">
				<CircleAlertIcon aria-hidden="true" />
				<AlertTitle>{problem.title}</AlertTitle>
				<AlertDescription>{problem.text}</AlertDescription>
			</Alert>
		</div>
	{:else if check.chance}
		{const answer = $derived(check.chance)}
		{const change = $derived(answer.change)}
		<Section title={changeTitle(answer.outcome)} bind:ref={answerBox}>
			{#snippet tag()}
				{#if answer.demonstration && change !== null}<DemonstrationBadge />{/if}
			{/snippet}
			<div class="@container grid gap-4">
				{#if change !== null}
					{const color = $derived(deltaClass(change))}
					<!-- One with no color is words, which are longer than a number, so they are smaller. -->
					<p
						class={cn(
							'font-semibold tabular-nums',
							color ? 'text-5xl @max-3xs:text-4xl' : 'text-3xl',
							color || 'text-secondary'
						)}
						data-testid="score-change"
					>
						{changeFigure(change)}
					</p>
				{/if}
				<div class="grid max-w-md gap-2">
					{#if answer.outcome === 'unrated'}
						<p class="text-secondary">{unrated(answer.unrated)}</p>
					{:else}
						<!-- Right under the number: a win that shows a fall can look like a mistake. -->
						{#if answer.explanation}<p class="text-secondary">{answer.explanation}</p>{/if}
						{#if change !== null}<p class="text-secondary">{changeSentence(format, change)}</p>{/if}
						<p class="text-muted">{askedSentence(answer)}</p>
						{#if change !== null}<p class="text-muted">{changeNote(format, answer.kind)}</p>{/if}
					{/if}
				</div>
			</div>
		</Section>
	{/if}
{/if}
