<script lang="ts">
	import { onDestroy, tick } from 'svelte';
	import { resolve } from '$app/paths';
	import {
		ROUTES,
		SCORE_INPUT_MAX_LENGTH,
		todayLocal,
		type GameTarget,
		type MatchCode,
		type MatchFormat,
		type PlayerCode,
		type ScoringType,
		type WinBy
	} from '#lib/domain/index.js';
	import ChevronDownIcon from '@lucide/svelte/icons/chevron-down';
	import CircleAlertIcon from '@lucide/svelte/icons/circle-alert';
	import { Alert, AlertAction, AlertDescription, AlertTitle } from '#lib/ui/alert/index.js';
	import { Button } from '#lib/ui/button/index.js';
	import { FieldError, FieldLegend, FieldSet, fieldA11y } from '#lib/ui/field/index.js';
	import { sectionClass } from '#lib/ui/section/index.js';
	import { Segmented } from '#lib/ui/segmented/index.js';
	import { cn } from '#lib/ui/utils.js';
	import { Spinner } from '#lib/ui/spinner/index.js';
	import { Input } from '#lib/ui/input/index.js';
	import { Label } from '#lib/ui/label/index.js';
	import {
		createDraftStore,
		isBlank,
		noDrafts,
		parseDraft,
		type Draft,
		type DraftStore
	} from '../draft.js';
	import {
		RecordForm,
		SETTLE_REASON_MAX_LENGTH,
		SETTLE_REASON_NOTE,
		SETTLE_SUBMIT_NOTE,
		SETTLE_VOID_SUBMIT_NOTE,
		type QueueFn
	} from '../form.svelte.js';
	import type { LookupFn } from '../code-names.js';
	import { session } from '#lib/features/auth/index.js';
	import {
		INVITE_HELP,
		lookupPlayer,
		searchPlayers,
		type SearchFn
	} from '#lib/features/find-players/index.js';
	import {
		correctDisputedMatch,
		correctDisputedVoid,
		correctMatch,
		queueMatch,
		submitMatch,
		type SubmitFn,
		type SubmitResult
	} from '../service.js';
	import { SameTeamsQuestion } from '#lib/features/same-teams/index.js';
	import type { OrganizerForm } from '../organizer-form.js';
	import PlayerSlot from './player-slot.svelte';

	let {
		own = null,
		onrecorded,
		onqueued,
		onsame,
		fixing,
		correcting,
		settling,
		organizer,
		onrefused,
		submit,
		settle,
		queue,
		search = searchPlayers,
		lookup = lookupPlayer,
		drafts: keptDrafts
	}: {
		/**
		 * The signed-in player's own OPEN code. In `settling` mode it is the first team's first
		 * player instead, since the organizer plays in neither team. Left out with `organizer`.
		 */
		own?: PlayerCode | null;
		/**
		 * Called once the match is saved. The backend records the submitter's team confirmation with
		 * the match, so `result.match` waits on the other team only. For a correction, `result.match`
		 * is the new match, with a new code. The old one is voided.
		 */
		onrecorded: (result: SubmitResult) => void;
		/**
		 * Called when there was no connection and the match was kept on this device instead, to be
		 * sent later (frontend#33). Never for a correction.
		 */
		onqueued?: () => void;
		/**
		 * Called with the match already on OPEN when the player says theirs is the same one
		 * (frontend#783). Nothing was sent.
		 */
		onsame?: (code: MatchCode) => void;
		/**
		 * Start from a queued match the backend refused: `form` as it was kept, and the backend's
		 * field errors, shown on their fields.
		 */
		fixing?: { form: unknown; fields: Record<string, string[]> };
		/**
		 * Correct this match instead of recording a new one. `draft` is where the form starts
		 * (`correctionDraft`). The players and the format stay fixed, and nothing is kept between
		 * visits.
		 */
		correcting?: { code: MatchCode; draft: Draft };
		/**
		 * Settle a dispute as the Event's organizer by correcting this match. `own` is then the first
		 * team's first player, not the signed-in account, and `name` is theirs. `draft` is where the
		 * form starts (`correctionDraft(match, own)`). It works like `correcting`, and asks for a
		 * reason too. `onrecorded` gets the correction, confirmed. `voided` is for a match that is
		 * voided already, whose void was disputed (`correctDisputedVoid`).
		 */
		settling?: { code: MatchCode; draft: Draft; name: string; voided?: boolean };
		/**
		 * An Event's organizer adds a match, or corrects one, with every player and the format open
		 * to change. Nothing is kept between visits.
		 */
		organizer?: OrganizerForm;
		/** A settle got 409 (`conflict`) or 404 (`organizer`), so the page can react. */
		onrefused?: (kind: 'conflict' | 'organizer') => void;
		/** The service that sends the match. Tests pass a stand-in. */
		submit?: SubmitFn;
		/** The service that sends an organizer's correction. Tests pass a stand-in. */
		settle?: typeof correctDisputedMatch;
		/** What keeps a match on the device when there is no connection. Tests pass a stand-in. */
		queue?: QueueFn;
		/** The name search. Tests pass a stand-in. */
		search?: SearchFn;
		/** Finds the player behind a typed code, for their name. Tests pass a stand-in. */
		lookup?: LookupFn;
		/** Where the draft is kept between visits. Tests pass a stand-in. */
		drafts?: DraftStore;
	} = $props();

	// The form belongs to one player and one match. The page remounts this if either changes.
	// svelte-ignore state_referenced_locally
	const settles = settling;
	// svelte-ignore state_referenced_locally
	const target = settles ?? correcting;
	// svelte-ignore state_referenced_locally
	const organizes = organizer;
	// Only a player's own new match keeps a draft to come back to, as the invite says.
	// A return to a fix starts from the refused copy again, so a fix gets its own sentence.
	const invite = $derived.by(() => {
		if (organizer || correcting || settling) return '';
		return fixing ? INVITE_HELP.fixing : INVITE_HELP.record;
	});
	/** Saving replaces a match, so the form says "correction". */
	const corrects = target !== undefined || organizes?.asksReason === true;
	const asksReason = settles !== undefined || organizes?.asksReason === true;
	// svelte-ignore state_referenced_locally
	const drafts = target || organizes ? noDrafts : (keptDrafts ?? createDraftStore());
	const send: SubmitFn = (input, player, options) =>
		organizes
			? organizes.send(input, form.reason.trim())
			: settles
				? (settle ?? (settles.voided ? correctDisputedVoid : correctDisputedMatch))(
						settles.code,
						input,
						form.reason.trim(),
						options
					)
				: submit
					? submit(input, player, options)
					: target
						? correctMatch(target.code, input, player, options)
						: submitMatch(input, player, options);
	// svelte-ignore state_referenced_locally
	const form = new RecordForm(own, {
		correcting: target !== undefined,
		settling: settles !== undefined,
		ofVoid: settles?.voided,
		organizer: organizes ?? null,
		// The players of a correction are the match's, and stay as they are.
		lookup: target ? undefined : lookup
	});
	if (target) form.restore(target.draft);
	if (organizes) form.restore(organizes.draft);

	// Put back what this player had entered before a reload or a stray tap, and keep it current.
	// svelte-ignore state_referenced_locally
	const draftOwner = own ?? '';
	const kept = drafts.read(draftOwner);
	if (kept) form.restore(kept);

	// A refused queued match replaces any kept draft: the player chose to fix it.
	// svelte-ignore state_referenced_locally
	const fix = target || organizes ? undefined : fixing;
	const fixDraft = fix ? parseDraft(fix.form) : null;
	if (fix && fixDraft) form.restore(fixDraft);
	if (fix) form.showServerErrors(fix.fields);
	form.lookUpNames();
	onDestroy(() => form.stopLookups());
	onDestroy(session.onLeaveSignedIn(() => form.stopLookups()));
	// svelte-ignore state_referenced_locally
	const keep: QueueFn | undefined = target || organizes ? undefined : (queue ?? queueMatch);

	$effect(() => {
		const draft = form.draft;
		// A sign out just deleted what was kept, and the form can stay on screen a moment longer.
		if (session.signingOut || session.status === 'signed_out') return;
		if (isBlank(draft, todayLocal())) drafts.clear(draftOwner);
		else drafts.write(draftOwner, draft);
	});

	let summaryBox = $state<HTMLDivElement | null>(null);
	let questionBox = $state<HTMLDivElement | null>(null);
	let failureBox = $state<HTMLDivElement | null>(null);

	const errors = $derived(form.errors);
	const summary = $derived(form.submitted ? form.summary : []);
	const over = $derived(form.failure?.kind === 'organizer-change' && form.failure.final);
	// Read again on focus and on submit, so a form left open past midnight does not allow tomorrow.
	let maxDate = $state(lastDate());
	/** Day 30 for a new match, or the first day of an organizer's Event when that is later. */
	const minDate = $derived.by(() => {
		const start = organizes?.dates.min;
		return start && form.earliest && start < form.earliest
			? form.earliest
			: (start ?? form.earliest);
	});
	/** Today, or the last day of an organizer's Event once that has passed. */
	function lastDate(): string {
		const today = todayLocal();
		const end = organizes?.dates.max;
		return end && end < today ? end : today;
	}

	async function onsubmit(event: SubmitEvent) {
		event.preventDefault();
		// The button is aria-disabled while sending, so Enter in a field can still land here.
		if (form.sending || over) return;
		maxDate = lastDate();
		await finish(await form.send(send, keep, organizes?.explain));
	}

	/** "Yes, we played again": sends it with the earlier matches named. */
	const playedAgain = async () => finish(await form.answerAgain(send, keep));

	/** "No, it's the same match": nothing is sent, so the draft is done too. */
	function sameMatch() {
		const code = form.sameMatchCode;
		if (!code) return;
		form.stopLookups();
		drafts.clear(draftOwner);
		onsame?.(code);
	}

	async function finish(result: Awaited<ReturnType<RecordForm['send']>>) {
		// An organizer's correction that answers after the member left sends them nowhere. The page's
		// `settle` keeps what the answer says (the cache, the toast) before this point.
		if ((settles || organizes) && destroyed) return;
		if (result === 'queued') {
			// The queue has the match now, so the draft is done. A late name would write it again.
			form.stopLookups();
			drafts.clear(draftOwner);
			onqueued?.();
			return;
		}
		if (result) {
			// The match is saved, so the draft is done. A late name would write it again.
			form.stopLookups();
			drafts.clear(draftOwner);
			onrecorded(result);
			return;
		}
		await tick();
		// Field errors take focus first. Otherwise it is the question, or the notice of what failed.
		(summaryBox ?? questionBox ?? failureBox)?.focus();
		const refused = form.failure?.kind;
		if (settles && (refused === 'conflict' || refused === 'organizer')) onrefused?.(refused);
	}

	let destroyed = false;
	onDestroy(() => (destroyed = true));

	// What the form calls each team. An organizer is in neither team.
	const words =
		settles || organizes
			? {
					teamA: 'First team',
					teamB: 'Second team',
					pointsA: "first team's points",
					pointsB: "second team's points",
					columnA: 'First',
					columnB: 'Second'
				}
			: {
					teamA: 'Your team',
					teamB: 'Opponents',
					pointsA: "your team's points",
					pointsB: "opponents' points",
					columnA: 'You',
					columnB: 'Opponents'
				};
	/** An organizer's player slot, such as "First team, second player: name or OPEN code". */
	const slotLabel = (team: 'First' | 'Second', place: 'first' | 'second') =>
		`${team} team, ${form.doubles ? `${place} player` : 'player'}: name or OPEN Code`;
	const reasonA11y = $derived(
		fieldA11y({
			id: 'settle-reason',
			error: errors.reason?.[0] ?? '',
			hint: SETTLE_REASON_NOTE,
			keepHint: true
		})
	);

	function focusField(event: MouseEvent, id: string) {
		event.preventDefault();
		const element = document.getElementById(id);
		// A radio group takes focus on its chosen radio, as the arrow keys expect.
		const radio = element?.querySelector<HTMLElement>('[role="radio"][aria-checked="true"]');
		(radio ?? element)?.focus();
	}

	async function addGame() {
		if (!form.addGame()) return;
		await tick();
		document.getElementById(`game-${form.games.length - 1}-a`)?.focus();
	}

	/** Keep focus in the games: the row now in this place, else the one before, else the add button. */
	async function removeGame(index: number) {
		form.removeGame(index);
		await tick();
		const target =
			document.getElementById(`game-${index}-a`) ??
			document.getElementById(`game-${index - 1}-a`) ??
			document.getElementById('add-game');
		target?.focus();
	}

	const SCORE_CAP_HELP = 'The score a game ends at, even without the win-by margin.';
	const first = (key: string) => errors[key]?.[0] ?? '';
	const dateA11y = $derived(
		fieldA11y({ id: 'played-on', error: first('played_on'), hint: form.dateHint })
	);
	const winByA11y = $derived(fieldA11y({ id: 'win-by', error: first('win_by') }));
	const scoreCapA11y = $derived(
		fieldA11y({ id: 'score-cap', error: first('score_cap'), hint: SCORE_CAP_HELP, keepHint: true })
	);

	// The win-by and the cap sit behind one row, since most players never change them. It starts
	// open when one is not the usual, and an error in either opens it.
	let settingsOpen = $state(form.winBy !== 2 || form.scoreCap.trim() !== '');
	const settingsError = $derived(first('win_by') !== '' || first('score_cap') !== '');
	$effect.pre(() => {
		if (settingsError) settingsOpen = true;
	});
	/** What the closed row says is set, such as "Win by 1, score cap 15". */
	const settingsText = $derived.by(() => {
		const cap = form.scoreCap.trim();
		if (form.winBy === 2) return cap && `Score cap ${cap}`;
		return `Win by ${form.winBy}${cap && `, score cap ${cap}`}`;
	});

	let settingsRow = $state<HTMLElement | null>(null);
	/** Open the win-by and cap row from the error summary, and go to it. */
	async function showSettings(event: MouseEvent) {
		event.preventDefault();
		settingsOpen = true;
		await tick();
		settingsRow?.focus();
	}

	const gameA11y = (index: number) =>
		fieldA11y({ id: `game-${index}`, error: errors[`games.${index}`]?.[0] ?? '' });
</script>

<svelte:window ononline={() => form.lookUpNames()} />

<form {onsubmit} novalidate class="grid">
	{#if summary.length > 0}
		<div class="@container mt-8">
			<!-- Focusable, so a failed submit can move focus here. -->
			<Alert variant="destructive" id="error-summary" bind:ref={summaryBox} tabindex={-1}>
				<CircleAlertIcon aria-hidden="true" />
				<AlertTitle>
					{`${summary.length === 1 ? 'Fix 1 thing' : `Fix ${summary.length} things`} ${
						corrects
							? 'to save this correction'
							: organizes
								? 'to add this match'
								: 'to record this match'
					}`}
				</AlertTitle>
				<!-- Under the icon when large text leaves no room for a word beside it (frontend#844). -->
				<AlertDescription>
					<ul class="grid gap-1 text-secondary">
						{#each summary as entry (entry.key)}
							<li>
								{#if entry.target}
									{const target = $derived(entry.target)}
									<Button
										variant="link"
										size="inline"
										href="#{target}"
										onclick={(event) => focusField(event, target)}
									>
										{entry.message}
									</Button>
								{:else}
									{entry.message}
								{/if}
							</li>
						{/each}
					</ul>
					<!-- Not an error, so it is outside the list and the count above. -->
					{#if form.settingsHint}
						<p class="mt-2 text-secondary">
							<Button variant="link" size="inline" href="#win-by-and-cap" onclick={showSettings}>
								Played to a score cap, or win by 1? Set it in Scoring.
							</Button>
						</p>
					{/if}
				</AlertDescription>
			</Alert>
		</div>
	{/if}

	{#if own && form.question}
		<div class="@container mt-8">
			<SameTeamsQuestion
				bind:ref={questionBox}
				earlier={form.question}
				{own}
				busy={form.sending}
				onyes={() => void playedAgain()}
				onno={sameMatch}
			/>
		</div>
	{/if}

	{#if form.failure}
		<div class="@container mt-8">
			<Alert variant="destructive" bind:ref={failureBox} tabindex={-1}>
				<CircleAlertIcon aria-hidden="true" />
				<AlertTitle>
					{form.failure.kind !== 'other'
						? form.failure.message
						: target
							? "We couldn't correct this match"
							: "We couldn't record this match"}
				</AlertTitle>
				{#if form.failure.kind !== 'organizer-change'}
					<AlertDescription class="grid gap-1.5">
						{#if (form.failure.kind === 'organizer' || form.failure.kind === 'conflict') && settles}
							<p>
								<Button variant="link" size="inline" href={resolve(ROUTES.organizer)}>
									Back to disputes
								</Button>
							</p>
						{:else if form.failure.kind === 'duplicate' && settles}
							<p>Check the correction, then try again.</p>
							<p>
								<Button
									variant="link"
									size="inline"
									href={resolve('/matches/[code]', { code: settles.code })}
								>
									Back to the match
								</Button>
							</p>
						{:else if form.failure.kind === 'offline' && settles}
							<p>Check your connection, then try again.</p>
							<p>Everything you entered is still here.</p>
						{:else if form.failure.kind === 'organizer' && target}
							<p>
								Players can only correct a match that players recorded themselves. A match an
								organizer recorded, such as one played at an event, can only be changed by that
								organizer.
							</p>
							<p>
								<Button
									variant="link"
									size="inline"
									href={resolve('/matches/[code]', { code: target.code })}
								>
									Back to the match
								</Button>
							</p>
						{:else if form.failure.kind === 'conflict' && target}
							<p>
								Only a pending or disputed match can be corrected. It may have been confirmed or
								voided since you opened it.
							</p>
							<p>
								<Button
									variant="link"
									size="inline"
									href={resolve('/matches/[code]', { code: target.code })}
								>
									See where it stands
								</Button>
							</p>
						{:else if form.failure.kind === 'offline'}
							<p>
								Everything you entered is still here. Check your matches before you try again, so
								the same match is not recorded twice. Then connect to the internet and send it
								again.
							</p>
						{:else if form.failure.kind === 'duplicate'}
							{#if form.failure.matchCode}
								<p>
									<Button
										variant="link"
										size="inline"
										href={resolve('/matches/[code]', { code: form.failure.matchCode })}
									>
										See the match
									</Button>
								</p>
								<p>You may still need to confirm it.</p>
							{:else}
								<p>
									Look in <Button variant="link" size="inline" href={resolve(ROUTES.matches)}>
										your matches
									</Button> to find it. You may still need to confirm it.
								</p>
							{/if}
						{:else if form.failure.kind === 'forbidden'}
							<p>Everything you entered is still here.</p>
						{:else}
							<p>{form.failure.message}</p>
						{/if}
					</AlertDescription>
				{:else if form.failure.twoFactorLink}
					<AlertAction>
						<Button
							variant="outline"
							size="sm"
							class="max-w-full whitespace-normal"
							href={resolve(ROUTES.twoFactor)}
						>
							Set up two-factor
						</Button>
					</AlertAction>
				{/if}
			</Alert>
		</div>
	{/if}

	<FieldSet class={cn(sectionClass, 'gap-4')}>
		<FieldLegend>Match</FieldLegend>
		<div class="@container flex min-w-0 flex-wrap items-start gap-x-6 gap-y-4">
			{#if target}
				<!-- A correction keeps the same players, so the format can't change. -->
				<div class="grid gap-2">
					<p class="text-base font-semibold text-secondary">Format</p>
					<p class="flex min-h-11 items-center" data-testid="fixed-format">
						{form.doubles ? 'Doubles' : 'Singles'}
					</p>
				</div>
			{:else}
				<Segmented
					name="format"
					label="Format"
					options={[
						{ value: 'doubles', label: 'Doubles' },
						{ value: 'singles', label: 'Singles' }
					]}
					bind:value={() => form.format, (v) => (form.format = v as MatchFormat)}
				/>
			{/if}
			<div class="grid min-w-0 grid-cols-1 gap-2">
				<Label for="played-on">Date played</Label>
				<Input
					id="played-on"
					type="date"
					bind:value={form.playedOn}
					min={minDate}
					max={maxDate}
					class="w-52 max-w-full @max-3xs:px-3"
					onfocus={() => {
						maxDate = lastDate();
						form.refreshEarliest();
					}}
					{...dateA11y.attrs}
					onblur={() => form.touch('played_on')}
				/>
				{#if errors.played_on}
					<FieldError id={dateA11y.errorId}>{first('played_on')}</FieldError>
				{:else if form.dateHint}
					<p id={dateA11y.hintId} class="text-base text-muted">{form.dateHint}</p>
				{/if}
			</div>
		</div>
	</FieldSet>

	<FieldSet class={cn(sectionClass, 'gap-4')}>
		<FieldLegend>Players</FieldLegend>
		{#if settles}
			<p class="max-w-md text-base text-muted">
				A correction keeps the same players. If the players are wrong,
				{settles.voided ? 'keep the void' : 'void the match'} instead.
			</p>
		{:else if target}
			<p class="max-w-md text-base text-muted">
				A correction keeps the same players. If the players are wrong, dispute the match instead.
			</p>
		{/if}
		{#each organizes?.playerNotes ?? [] as note (note)}
			<p class="max-w-md text-base text-muted">{note}</p>
		{/each}

		<div class="@container grid gap-3" role="group" aria-labelledby="team-a-title">
			<h2 id="team-a-title" class="text-base font-semibold text-secondary">{words.teamA}</h2>
			{#if settles}
				<PlayerSlot
					id="first-player"
					label="First team, first player"
					code={form.firstCode}
					name={settles.name}
					fixed
					oncommit={() => {}}
					onremove={() => {}}
				/>
			{:else if organizes}
				<PlayerSlot
					id="first-player"
					label={slotLabel('First', 'first')}
					code={form.first.code}
					name={form.first.name}
					notFound={form.first.notFound}
					exclude={form.taken}
					{search}
					onpick={(hit) => form.choose(form.first, hit)}
					bind:text={form.first.text}
					error={first('team_a.0') || first('team_a')}
					oncommit={() => form.commit(form.first)}
					onremove={() => form.remove(form.first)}
				/>
			{:else}
				<PlayerSlot
					id="you"
					label="Your OPEN Code"
					code={form.firstCode}
					locked
					oncommit={() => {}}
					onremove={() => {}}
				/>
			{/if}
			{#if form.doubles}
				<PlayerSlot
					id="partner"
					label={organizes ? slotLabel('First', 'second') : 'Your partner: name or OPEN Code'}
					placeholder="Name or P-XXXX-XXXX"
					code={form.partner.code}
					fixed={target !== undefined}
					name={form.partner.name}
					notFound={form.partner.notFound}
					exclude={form.taken}
					{invite}
					{search}
					onpick={(hit) => form.choose(form.partner, hit)}
					bind:text={form.partner.text}
					error={first('team_a.1') || (organizes ? '' : first('team_a'))}
					oncommit={() => form.commit(form.partner)}
					onremove={() => form.remove(form.partner)}
				/>
			{/if}
		</div>

		<div class="@container grid gap-3" role="group" aria-labelledby="team-b-title">
			<h2 id="team-b-title" class="text-base font-semibold text-secondary">{words.teamB}</h2>
			{#each form.visibleOpponents as slot, index (index)}
				<PlayerSlot
					id="opponent-{index}"
					label={organizes
						? slotLabel('Second', index === 0 ? 'first' : 'second')
						: form.doubles
							? `${index === 0 ? 'First' : 'Second'} opponent: name or OPEN Code`
							: 'Your opponent: name or OPEN Code'}
					code={slot.code}
					fixed={target !== undefined}
					name={slot.name}
					notFound={slot.notFound}
					exclude={form.taken}
					{invite}
					{search}
					onpick={(hit) => form.choose(slot, hit)}
					bind:text={slot.text}
					error={first(`team_b.${index}`) || (index === 0 ? first('team_b') : '')}
					oncommit={() => form.commit(slot)}
					onremove={() => form.remove(slot)}
				/>
			{/each}
		</div>
	</FieldSet>

	<FieldSet class={cn(sectionClass, 'gap-4')}>
		<FieldLegend>Scoring</FieldLegend>
		<div class="flex min-w-0 flex-wrap items-start gap-x-6 gap-y-4">
			<Segmented
				name="target"
				label="Games to"
				options={[
					{ value: '11', label: '11' },
					{ value: '15', label: '15' },
					{ value: '21', label: '21' }
				]}
				bind:value={
					() => String(form.gameTarget), (v) => (form.gameTarget = Number(v) as GameTarget)
				}
			/>
			<Segmented
				name="scoring"
				label="Scoring"
				options={[
					{ value: 'side_out', label: 'Side-out' },
					{ value: 'rally', label: 'Rally' }
				]}
				bind:value={() => form.scoringType, (v) => (form.scoringType = v as ScoringType)}
			/>
		</div>
		<details bind:open={settingsOpen} class="group/settings">
			<!-- A press can't close the row over an error. -->
			<summary
				bind:this={settingsRow}
				id="win-by-and-cap"
				class="flex min-h-11 cursor-pointer list-none items-center gap-2 text-base font-semibold text-secondary [&::-webkit-details-marker]:hidden"
				onclick={(event) => {
					if (settingsError) event.preventDefault();
				}}
			>
				<ChevronDownIcon
					class="size-5 shrink-0 text-muted transition-transform group-open/settings:rotate-180 motion-reduce:transition-none"
					aria-hidden="true"
				/>
				<span class="flex min-w-0 flex-wrap gap-x-2">
					<span>Win by and score cap</span>
					{#if !settingsOpen && settingsText}
						<!-- A pause between the two for a screen reader. -->
						<span class="sr-only">,</span>
						<span class="font-normal text-muted">{settingsText}</span>
					{/if}
				</span>
			</summary>
			<div class="mt-2 grid gap-4">
				<div class="grid gap-2">
					<Segmented
						id="win-by"
						name="win-by"
						label="Win by"
						options={[
							{ value: '2', label: '2' },
							{ value: '1', label: '1' }
						]}
						bind:value={() => String(form.winBy), (v) => (form.winBy = Number(v) as WinBy)}
						{...winByA11y.attrs}
					/>
					{#if errors.win_by}
						<FieldError id={winByA11y.errorId}>{first('win_by')}</FieldError>
					{/if}
				</div>
				<div class="grid gap-2">
					<Label for="score-cap">Score cap (optional)</Label>
					<Input
						id="score-cap"
						bind:value={form.scoreCap}
						class="w-20 text-center tabular-nums"
						inputmode="numeric"
						autocomplete="off"
						maxlength={SCORE_INPUT_MAX_LENGTH}
						{...scoreCapA11y.attrs}
					/>
					<p id={scoreCapA11y.hintId} class="max-w-md text-base text-muted">{SCORE_CAP_HELP}</p>
					{#if errors.score_cap}
						<FieldError id={scoreCapA11y.errorId}>{first('score_cap')}</FieldError>
					{/if}
				</div>
			</div>
		</details>
	</FieldSet>

	<FieldSet class={cn(sectionClass, 'gap-4')}>
		<FieldLegend>Games</FieldLegend>
		<div class="grid max-w-sm grid-cols-1">
			<div class="flex flex-wrap items-center gap-x-2 pb-2 text-xs text-faint" aria-hidden="true">
				<span class="w-20"></span>
				<!-- Laid out like a row's two boxes, so each word stays over its box. With large text the
				     second word can be wider than its box: it then takes room from the gap, not from the
				     page's margin (frontend#853). -->
				<span class="flex min-w-0 items-center gap-x-2">
					<span class="w-16 min-w-0 text-center">{words.columnA}</span><span class="w-4"
					></span><span class="w-16 min-w-min text-center">
						{words.columnB}
					</span>
				</span>
			</div>
			{#each form.games as game, index (index)}
				{const gameError = $derived(errors[`games.${index}`]?.[0] ?? '')}
				{const a11y = $derived(gameA11y(index))}
				<!-- A row's error waits for submit. Shown on blur, it would push the submit button down
				     before the click lands, and the first click would miss. -->
				<div
					class="grid grid-cols-1 gap-1.5 border-t border-line py-2.5"
					role="group"
					aria-label="Game {index + 1}"
				>
					<!-- Wraps on the narrowest phones, where Remove does not fit on the line. -->
					<div class="flex flex-wrap items-center gap-x-2">
						<span class="w-20 text-base font-semibold text-secondary">Game {index + 1}</span>
						<!-- The two scores stay together on one line, and narrow when large text leaves less
						     room than their widths (frontend#844). -->
						<div class="flex min-w-0 items-center gap-x-2">
							<Input
								id="game-{index}-a"
								bind:value={game.a}
								class="w-16 px-0 text-center text-lg font-semibold tabular-nums"
								inputmode="numeric"
								autocomplete="off"
								maxlength={SCORE_INPUT_MAX_LENGTH}
								aria-label="Game {index + 1}, {words.pointsA}"
								{...a11y.attrs}
							/>
							<span class="w-4 text-center text-muted" aria-hidden="true">–</span>
							<Input
								id="game-{index}-b"
								bind:value={game.b}
								class="w-16 px-0 text-center text-lg font-semibold tabular-nums"
								inputmode="numeric"
								autocomplete="off"
								maxlength={SCORE_INPUT_MAX_LENGTH}
								aria-label="Game {index + 1}, {words.pointsB}"
								{...a11y.attrs}
							/>
						</div>
						{#if form.canRemoveGame}
							<Button
								type="button"
								variant="ghost"
								class="ml-auto min-h-11 px-3 text-sm font-normal text-muted hover:text-secondary"
								aria-label="Remove game {index + 1}"
								onclick={() => removeGame(index)}
							>
								Remove
							</Button>
						{/if}
					</div>
					{#if gameError}
						<FieldError id={a11y.errorId}>{gameError}</FieldError>
					{/if}
				</div>
			{/each}
			{#if errors.games}
				<FieldError id="games-error">{first('games')}</FieldError>
			{/if}
		</div>
		<div>
			{#if form.canAddGame}
				<Button
					id="add-game"
					type="button"
					variant="ghost"
					size="sm"
					class="mt-2 min-h-11 px-3"
					onclick={addGame}
				>
					<span aria-hidden="true">+</span> Add a game
				</Button>
			{/if}
			<p class="mt-2 text-sm text-faint">Up to 5 games.</p>
		</div>
	</FieldSet>

	{#if asksReason}
		<FieldSet class={cn(sectionClass, 'gap-4')}>
			<FieldLegend>Reason</FieldLegend>
			<div class="grid gap-2">
				<!-- The legend above says it: the label is for the field's own name. -->
				<Label for="settle-reason" class="sr-only">Reason</Label>
				<textarea
					id="settle-reason"
					name="reason"
					bind:value={form.reason}
					maxlength={SETTLE_REASON_MAX_LENGTH}
					rows="4"
					{...reasonA11y.attrs}
					class="min-h-32 w-full max-w-md rounded-3xl border border-field bg-surface px-5 py-3 text-base text-secondary transition-colors placeholder:text-faint hover:border-muted aria-invalid:border-danger aria-invalid:ring-1 aria-invalid:ring-danger aria-invalid:ring-inset"
				></textarea>
				<p id={reasonA11y.hintId} class="max-w-md text-base text-muted">{SETTLE_REASON_NOTE}</p>
				{#if errors.reason}
					<FieldError id={reasonA11y.errorId}>{first('reason')}</FieldError>
				{/if}
			</div>
		</FieldSet>
	{/if}

	<!-- Gone when sending again would fail the same way: the notice above says why. -->
	{#if !over}
		<div class={cn(sectionClass, 'grid gap-3')}>
			<!-- A label on several lines, with large text, gets a rounded box with less side padding: a
			     full radius would draw a tall oval (frontend#853). -->
			<div class="@container">
				<Button
					type="submit"
					class="max-w-full whitespace-normal @max-3xs:rounded-3xl @max-3xs:px-4"
					aria-disabled={form.sending}
					aria-describedby={target || organizes ? 'submit-note' : undefined}
				>
					{#if form.sending}<Spinner />{/if}
					{#if corrects}
						{form.sending ? 'Saving…' : 'Save the correction'}
					{:else if organizes}
						{form.sending ? 'Adding…' : 'Add the match'}
					{:else}
						{form.sending ? 'Recording…' : 'Record and confirm score'}
					{/if}
				</Button>
			</div>
			<!-- The button says what a new match does. A correction does more, so it gets a warning. -->
			{#if organizes}
				<p id="submit-note" class="max-w-md text-base text-muted">{organizes.submitNote}</p>
			{:else if settles}
				<p id="submit-note" class="max-w-md text-base text-muted">
					{settles.voided ? SETTLE_VOID_SUBMIT_NOTE : SETTLE_SUBMIT_NOTE}
				</p>
			{:else if target}
				<p id="submit-note" class="max-w-md text-base text-muted">
					This voids the match and records the corrected one with a new match code. It confirms the
					score for your team.
				</p>
			{/if}
		</div>
	{/if}
</form>
