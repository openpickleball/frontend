<script lang="ts">
	import { onDestroy, tick, untrack } from 'svelte';
	import ArrowLeftIcon from '@lucide/svelte/icons/arrow-left';
	import ArrowRightIcon from '@lucide/svelte/icons/arrow-right';
	import CheckIcon from '@lucide/svelte/icons/check';
	import PencilIcon from '@lucide/svelte/icons/pencil';
	import PlusIcon from '@lucide/svelte/icons/plus';
	import TrashIcon from '@lucide/svelte/icons/trash';
	import XIcon from '@lucide/svelte/icons/x';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { isAppError } from '#lib/api/index.js';
	import {
		SCORE_INPUT_MAX_LENGTH,
		parseMatchCode,
		type Match,
		type MatchCode,
		type PlayerCode
	} from '#lib/domain/index.js';
	import { session } from '#lib/features/auth/index.js';
	import { myCode } from '#lib/features/players/index.js';
	import { RecordForm, correctMatch, correctionDraft } from '#lib/features/record-match/index.js';
	import { LoadingState } from '#lib/ui/loading-state/index.js';
	import {
		SimpleButton,
		SimpleDone,
		SimpleError,
		SimpleNotice,
		SimplePage,
		SimpleScoreField
	} from '#lib/ui/simple/index.js';
	import { countsNow } from '../action-answer.js';
	import { actionProblem } from '../action-problem.js';
	import { matchCache } from '../cache.svelte.js';
	import { formatDayMonth, formatName, matchCountLabel } from '../format.js';
	import { needsYou } from '../needs-you.svelte.js';
	import {
		confirmMatch,
		disputeMatch,
		findHold,
		getMatch,
		rememberCorrection
	} from '../services.js';
	import {
		CHANGED_TITLE,
		CHECK_TITLE,
		CONFIRMED_TITLE,
		DISPUTED_TITLE,
		DISPUTE_DOES,
		DISPUTE_ONCE,
		DISPUTE_TITLE,
		FIX_ASK_TITLE,
		FIX_SENT_TITLE,
		FIX_TITLE,
		WRONG_TITLE,
		cannotCorrectReason,
		confirmedText,
		disputedText,
		fixSentText,
		simpleCheckable,
		simpleNoStep,
		type SimpleCheckStep
	} from '../simple-check.js';
	import { DISPUTE_USED, canCorrect, matchStatusCopy } from '../status.js';
	import { stepBack } from '../step-back.js';
	import CodeGate from './code-gate.svelte';
	import MatchView from './match-view.svelte';
	import SimpleMatchSummary from './simple-match-summary.svelte';

	/**
	 * The match code from the address, as typed. The route mounts this again for another code, and
	 * `SimpleMatchView` for another account, so everything here belongs to one match and one
	 * account.
	 */
	let { code: raw }: { code: string } = $props();

	const parsed = $derived(parseMatchCode(raw));
	const code = $derived(parsed.ok ? parsed.value : null);

	// What the page shows: the standard page, a spinner, or one of the Simple steps.
	type View = 'loading' | 'standard' | 'check' | SimpleCheckStep;

	// The match as the API answered it here, for when the cache won't keep it. `failed`: the read
	// failed (a 404, a 401 or an error), and the standard page has the words for each.
	let fetched = $state<Match | null>(null);
	let failed = $state(false);
	const match = $derived(code ? (matchCache.get(code) ?? fetched ?? undefined) : undefined);
	// `MatchOut` has no hold field: the holds list says whether the match is held.
	const hold = $derived(code && match ? matchCache.holdOf(code) : undefined);
	const step = $derived(page.state.simpleCheck);

	// An ending of this visit: the step it is in the history, and the match as the action answered.
	let ended = $state<{ step: SimpleCheckStep; match: Match | null } | null>(null);
	// The match changed under an action (a 409): why the action did nothing.
	let changed = $state<{ reason: string } | null>(null);
	// The correction form, built once in a visit, when the player says the score is wrong.
	let form = $state<RecordForm | null>(null);
	// The games as they were when the player checked them, so the send step never shows other ones.
	let checkedGames = $state<string | null>(null);
	// While an action is out, the page keeps showing the step and the match it was pressed on.
	let frozen = $state<{ view: View; match: Match } | null>(null);
	// The step a refusal was given on, kept while the history stays on it, so the reason shows
	// there even when the match as answered would not offer that step (a repeat dispute).
	let held = $state<View | null>(null);
	let busy = $state<'confirm' | 'dispute' | 'correct' | null>(null);
	let error = $state<string | null>(null);
	let next = $state<{ match: Match; others: number } | null>(null);

	let destroyed = false;
	onDestroy(() => (destroyed = true));
	// True once the player opened a step or pressed an action in this visit, or it opened on the
	// "Right score sent" ending its send made.
	let started = false;

	/** The step the history asks for, while its conditions hold. Otherwise the first, or the standard page. */
	const live = $derived.by((): View => {
		if (!code) return 'standard';
		// What this visit already answered wins over a failed background read.
		if (ended && step === ended.step) return ended.step;
		if (changed && step === 'changed') return 'changed';
		if (failed) return 'standard';
		if (!match) return 'loading';
		if (!simpleCheckable(match, hold)) return 'standard';
		if (step === 'wrong' && simpleNoStep(match) === 'wrong') return 'wrong';
		const fixing = form !== null && canCorrect(match);
		if (step === 'fix' && fixing) return 'fix';
		if (step === 'fix-ask' && fixing && checkedGames === JSON.stringify(form?.games)) {
			return 'fix-ask';
		}
		if (step === 'dispute' && match.canDispute) return 'dispute';
		return 'check';
	});
	const view = $derived(frozen?.view ?? held ?? live);
	const shown = $derived(frozen?.match ?? match);

	// The correction page's correction says once that the player just saved it. Here that is the
	// "Right score sent" ending, which the send put in the history. A correction saved on the
	// standard correction page has no step, and the standard page takes the flag.
	const justCorrected = untrack(() =>
		code && page.state.simpleCheck === 'fix-sent' ? matchCache.takeCorrected(code) : false
	);
	if (justCorrected) {
		started = true;
		ended = { step: 'fix-sent', match: null };
		void loadNext();
	}

	// A reason belongs to the step it was given on.
	$effect(() => {
		void step;
		untrack(() => {
			error = null;
			held = null;
		});
	});

	/** A button's own press, which does nothing while an action is out. */
	function whenIdle(press: () => void): () => void {
		return () => {
			if (!busy) press();
		};
	}

	/** Keep a match the API returned, in the cache and on the page. */
	function adopt(found: Match) {
		matchCache.remember(found);
		fetched = found;
	}

	/** Read the match and whether it is held, side by side. A failed hold read leaves it unknown. */
	async function read(current: MatchCode): Promise<Match> {
		const [matchRead] = await Promise.allSettled([
			getMatch(current, { remember: false }),
			findHold(current)
		]);
		if (matchRead.status === 'rejected') throw matchRead.reason;
		return matchRead.value;
	}

	// The newest read or action owns the match: an action bumps `run`, so a read sent before it is
	// never adopted after its answer.
	let run = 0;
	async function load(current: MatchCode) {
		const token = ++run;
		try {
			const found = await read(current);
			if (token === run && !destroyed) adopt(found);
		} catch {
			// The standard page says why a read failed, but not once the player is checking a copy.
			if (token === run && !destroyed && !(started && match)) failed = true;
		}
	}

	$effect(() => {
		// Read again when the signed-in player changes.
		void [code, myCode.code];
		const current = code;
		if (myCode.status === 'ready' && current) untrack(() => void load(current));
	});

	// Shallow routing: each step is an entry in the browser's history (frontend#760), at the
	// match's own address, so the phone's back button goes back one step.
	function push(to: SimpleCheckStep) {
		if (!code) return;
		started = true;
		void goto(resolve('/matches/[code]', { code }), {
			shallow: true,
			state: { simpleCheck: to }
		}).then(toTop);
	}

	/**
	 * A shallow goto keeps the scroll position, and `SimplePage` focuses its title without
	 * scrolling, so a new step starts at the top. At once, with no motion.
	 */
	async function toTop() {
		await tick();
		window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
	}

	/** Replace this entry: an ending, or the page a refusal shows, so back never sends it again. */
	async function replace(to: SimpleCheckStep | null) {
		if (!code) return;
		await goto(resolve('/matches/[code]', { code }), {
			shallow: true,
			replace: true,
			state: to ? { simpleCheck: to } : {}
		});
		await toTop();
	}

	/** The page's own "go back": one step back for a pushed step, otherwise the first step. */
	function goBack() {
		if (page.state.simpleCheck) stepBack();
		else void replace(null);
	}

	function openNo(own: PlayerCode) {
		if (!match) return;
		const to = simpleNoStep(match);
		if (to === 'fix') openFix(own);
		else if (to) push(to);
	}

	function openFix(own: PlayerCode) {
		if (!match) return;
		if (!form) {
			const draft = correctionDraft(match, own);
			if (!draft) return;
			const made = new RecordForm(own, { correcting: true });
			made.restore(draft);
			form = made;
		}
		push('fix');
	}

	/** True when the answer is no longer for this page: it closed, or another account signed in. */
	function gone(sentBy: string | null): boolean {
		return destroyed || session.email !== sentBy;
	}

	/**
	 * Run an action. The page keeps the step it was pressed on until the answer is dealt with. When
	 * `act` says so, focus goes to the reason it left on the page.
	 */
	async function action(kind: 'confirm' | 'dispute' | 'correct', act: () => Promise<boolean>) {
		if (busy || !match) return;
		started = true;
		run++;
		busy = kind;
		error = null;
		const pressedOn = page.state.simpleCheck;
		const pressedView = view;
		frozen = { view, match };
		const focusError = await act().catch(() => false);
		// A reason stays on the step it was pressed on. When the phone's back button moved the step
		// meanwhile, it shows on the step the player is on: every step shows a reason.
		if (focusError && !destroyed && page.state.simpleCheck === pressedOn) held = pressedView;
		busy = null;
		frozen = null;
		if (!focusError || destroyed) return;
		await tick();
		document.getElementById('simple-error')?.focus();
	}

	/** End the check with an ending page, in place of the entry it was pressed on. */
	async function end(to: SimpleCheckStep, updated: Match) {
		ended = { step: to, match: updated };
		void loadNext();
		await replace(to);
	}

	/**
	 * The API refused an action. A 409 means the match changed: read it again and say where it
	 * stands. Otherwise say why on the step. Returns true when the reason is on the step.
	 */
	async function refused(
		acted: MatchCode,
		reason: string,
		conflict: boolean,
		sentBy: string | null
	) {
		if (conflict) {
			try {
				const found = await read(acted);
				if (gone(sentBy)) return false;
				adopt(found);
				changed = { reason };
				await replace('changed');
				return false;
			} catch {
				// The match did not load again: say why on the step.
			}
		}
		if (gone(sentBy)) return false;
		error = reason;
		return true;
	}

	function confirm() {
		const acted = code;
		if (!acted) return;
		const sentBy = session.email;
		void action('confirm', async () => {
			try {
				const updated = await confirmMatch(acted);
				if (gone(sentBy)) return false;
				adopt(updated);
				await end('confirmed', updated);
				return false;
			} catch (cause) {
				if (gone(sentBy)) return false;
				const conflict = isAppError(cause) && cause.kind === 'conflict';
				return refused(acted, actionProblem(cause, 'confirm'), conflict, sentBy);
			}
		});
	}

	function dispute() {
		const acted = code;
		if (!acted) return;
		const sentBy = session.email;
		void action('dispute', async () => {
			try {
				const updated = await disputeMatch(acted);
				if (gone(sentBy)) return false;
				adopt(updated);
				// Only an open dispute of this player's: the backend answers a second dispute with the
				// match as it was.
				if (updated.canWithdrawDispute) {
					await end('disputed', updated);
					return false;
				}
				error = DISPUTE_USED;
				return true;
			} catch (cause) {
				if (gone(sentBy)) return false;
				const conflict = isAppError(cause) && cause.kind === 'conflict';
				return refused(acted, actionProblem(cause, 'dispute'), conflict, sentBy);
			}
		});
	}

	// Set when a send came back with field errors, so the fix step puts focus on the first one.
	let focusFix = false;

	/** Focus the first error on the fix step: one about the match as a whole, or a game's. */
	function focusFirstError() {
		const whole = document.getElementById('fix-error');
		if (whole) return whole.focus();
		const index = form?.games.findIndex((_, i) => fixErrors[`games.${i}`]) ?? -1;
		if (index >= 0) document.getElementById(`game-${index}-a`)?.focus();
	}

	const fixErrors = $derived(form ? form.errors : {});
	// An error that is not a game's: the date, the scoring, the players, or the games as a whole.
	const wholeError = $derived.by(() => {
		const key = Object.keys(fixErrors).find((k) => !/^games\.\d+$/.test(k));
		if (!key) return null;
		const message = fixErrors[key][0];
		return key === 'games'
			? { text: message, standard: false }
			: {
					text: `${message} You can change the date, the scoring and the other details in the standard view.`,
					standard: true
				};
	});

	$effect(() => {
		if (view !== 'fix' || !focusFix) return;
		focusFix = false;
		void tick().then(focusFirstError);
	});

	async function check(event: SubmitEvent) {
		event.preventDefault();
		if (!form) return;
		form.submitted = true;
		if (form.summary.length > 0) {
			await tick();
			focusFirstError();
			return;
		}
		checkedGames = JSON.stringify(form.games);
		push('fix-ask');
	}

	function send() {
		const acted = code;
		const sending = form;
		if (!acted || !sending) return;
		const sentBy = session.email;
		void action('correct', async () => {
			// The correction page's own call (`RecordMatchForm` with `correcting`).
			const result = await sending.send((input, player, options) =>
				correctMatch(acted, input, player, options)
			);
			if (gone(sentBy)) return false;
			if (result && result !== 'queued') {
				rememberCorrection(result.match, acted);
				await goto(resolve('/matches/[code]', { code: result.match.code }), {
					replace: true,
					state: { simpleCheck: 'fix-sent' }
				});
				return false;
			}
			const failure = sending.failure;
			if (failure) return refused(acted, failure.message, failure.kind === 'conflict', sentBy);
			// Field errors: back to the fix, once, where they show at their games.
			focusFix = true;
			if (page.state.simpleCheck === 'fix-ask') goBack();
			else if (page.state.simpleCheck !== 'fix') push('fix');
			return false;
		});
	}

	/** The next match that needs the player, read again after the action. Nothing when the read fails. */
	async function loadNext() {
		const done = code;
		try {
			await needsYou.refresh();
			const list = needsYou.status === 'ready' ? needsYou.matches : await needsYou.read();
			if (destroyed) return;
			const others = list.filter((m) => m.code !== done);
			next = others.length > 0 ? { match: others[0], others: others.length } : null;
		} catch {
			next = null;
		}
	}

	function seeMatch() {
		changed = null;
		void replace(null);
	}

	const title = $derived(
		`${shown ? `${formatName(shown.format)}, ${formatDayMonth(shown.playedOn)}` : 'Match'} · OPEN Pickleball`
	);
	const sides = $derived(
		shown?.format === 'singles'
			? { yours: 'You', theirs: 'The other player', other: 'The other player' }
			: { yours: 'Your team', theirs: 'Other team', other: 'The other team' }
	);
	const corrected = $derived(
		form?.games.map((game) => ({ yours: Number(game.a), theirs: Number(game.b) }))
	);
</script>

<svelte:head>
	{#if view !== 'standard'}<title>{title}</title>{/if}
</svelte:head>

{#snippet problem()}
	{#if error}<SimpleError id="simple-error" role="alert" tabindex={-1} text={error} />{/if}
{/snippet}

{#snippet nextMatch()}
	{#if next}
		<SimpleButton
			variant="filled"
			icon={ArrowRightIcon}
			href={resolve('/matches/[code]', { code: next.match.code })}
		>
			Go to the next match that needs you
		</SimpleButton>
		<p>{matchCountLabel(next.others)} still {next.others === 1 ? 'needs' : 'need'} you.</p>
	{/if}
{/snippet}

{#if view === 'standard'}
	<MatchView code={raw} />
{:else}
	<CodeGate>
		{#snippet children(own: PlayerCode)}
			{#if view === 'loading' || !shown}
				<LoadingState label="Loading the match…" variant="page" />
			{:else if view === 'confirmed'}
				<SimpleDone title={CONFIRMED_TITLE} actions={next ? nextMatch : undefined}>
					{@const answered = ended?.match ?? shown}
					<p>{confirmedText(answered, matchCache.holdOf(answered.code), countsNow(answered))}</p>
				</SimpleDone>
			{:else if view === 'disputed'}
				<SimpleDone title={DISPUTED_TITLE} actions={next ? nextMatch : undefined}>
					<p>{disputedText(ended?.match ?? shown)}</p>
					<p>You can take it back later from the standard view.</p>
				</SimpleDone>
			{:else if view === 'fix-sent'}
				<SimpleDone title={FIX_SENT_TITLE} actions={next ? nextMatch : undefined}>
					<p>{fixSentText(shown)}</p>
				</SimpleDone>
			{:else if view === 'changed' && changed}
				{@const copy = matchStatusCopy(shown, hold)}
				<SimplePage title={CHANGED_TITLE}>
					<SimpleNotice title={copy.title}><p>{copy.text}</p></SimpleNotice>
					<SimpleError text={changed.reason} />
					<SimpleButton variant="filled" icon={ArrowRightIcon} onclick={seeMatch}>
						See the match
					</SimpleButton>
				</SimplePage>
			{:else if view === 'wrong'}
				<SimplePage title={WRONG_TITLE}>
					{@render problem()}
					<div class="grid gap-4">
						<SimpleButton icon={PencilIcon} onclick={() => openFix(own)}>
							The score is wrong
						</SimpleButton>
						<SimpleButton icon={XIcon} onclick={() => push('dispute')}>
							The match did not happen, or the players are wrong
						</SimpleButton>
					</div>
					<SimpleButton icon={ArrowLeftIcon} onclick={goBack}>Go back to the score</SimpleButton>
				</SimplePage>
			{:else if view === 'dispute'}
				{@const reason = cannotCorrectReason(shown)}
				<SimplePage title={DISPUTE_TITLE}>
					{#if reason}
						<p>{reason}</p>
						<p>If the score or the players are wrong, you can say the match is wrong.</p>
					{:else}
						<p>Do this when the match did not happen, or the wrong players are named.</p>
					{/if}
					<p>{DISPUTE_DOES}</p>
					<p>{DISPUTE_ONCE}</p>
					<SimpleMatchSummary match={shown} {own} />
					{@render problem()}
					<div class="grid gap-12">
						<!-- Gone once the answer says the player can't dispute (a repeat dispute): the
							reason above says why. -->
						{#if shown.canDispute}
							<SimpleButton
								variant="filled"
								icon={XIcon}
								aria-disabled={busy ? 'true' : undefined}
								onclick={dispute}
							>
								{busy === 'dispute' ? 'Sending…' : 'Yes, say the match is wrong'}
							</SimpleButton>
						{/if}
						<SimpleButton
							icon={ArrowLeftIcon}
							aria-disabled={busy ? 'true' : undefined}
							onclick={whenIdle(goBack)}
						>
							No, keep the match
						</SimpleButton>
					</div>
				</SimplePage>
			{:else if view === 'fix' && form}
				{@const fixing = form}
				<SimplePage title={FIX_TITLE}>
					<p>Change the numbers that are wrong. Tap + 1 point or − 1 point, or type the number.</p>
					{@render problem()}
					{#if wholeError}
						<SimpleError id="fix-error" tabindex={-1} text={wholeError.text} />
						{#if wholeError.standard && code}
							<SimpleButton href={resolve('/matches/[code]/correct', { code })}>
								Correct the score in the standard view
							</SimpleButton>
						{/if}
					{/if}
					<form novalidate class="grid gap-12" onsubmit={check}>
						{#each fixing.games as game, index (index)}
							{@const gameError = fixErrors[`games.${index}`]?.[0]}
							{@const errorId = gameError ? `game-${index}-error` : undefined}
							<fieldset class="grid min-w-0 gap-4">
								<legend class="mb-4 font-semibold">Game {index + 1}</legend>
								{#if gameError}<SimpleError id="game-{index}-error" text={gameError} />{/if}
								<div class="flex flex-wrap gap-4">
									<SimpleScoreField
										id="game-{index}-a"
										label={sides.yours}
										name="{sides.yours.toLowerCase()}, game {index + 1}"
										bind:value={game.a}
										maxlength={SCORE_INPUT_MAX_LENGTH}
										invalid={gameError !== undefined}
										describedBy={errorId}
									/>
									<SimpleScoreField
										id="game-{index}-b"
										label={sides.theirs}
										name="{sides.theirs.toLowerCase()}, game {index + 1}"
										bind:value={game.b}
										maxlength={SCORE_INPUT_MAX_LENGTH}
										invalid={gameError !== undefined}
										describedBy={errorId}
									/>
								</div>
								{#if fixing.canRemoveGame}
									<SimpleButton
										type="button"
										icon={TrashIcon}
										onclick={() => fixing.removeGame(index)}
									>
										Remove game {index + 1}
									</SimpleButton>
								{/if}
							</fieldset>
						{/each}
						{#if fixing.canAddGame}
							<SimpleButton type="button" icon={PlusIcon} onclick={() => fixing.addGame()}>
								Add a game
							</SimpleButton>
						{/if}
						<SimpleButton type="submit" variant="filled" icon={CheckIcon}>
							Check the new score
						</SimpleButton>
					</form>
				</SimplePage>
			{:else if view === 'fix-ask'}
				<SimplePage title={FIX_ASK_TITLE}>
					<SimpleMatchSummary match={shown} {own} games={corrected} />
					<p>{sides.other} will be asked to check the new score.</p>
					{@render problem()}
					<div class="grid gap-12">
						<SimpleButton
							variant="filled"
							icon={CheckIcon}
							aria-disabled={busy ? 'true' : undefined}
							onclick={send}
						>
							{busy === 'correct' ? 'Sending…' : 'Yes, send the right score'}
						</SimpleButton>
						<SimpleButton
							icon={PencilIcon}
							aria-disabled={busy ? 'true' : undefined}
							onclick={whenIdle(goBack)}
						>
							No, change it again
						</SimpleButton>
					</div>
				</SimplePage>
			{:else}
				{@const noStep = simpleNoStep(shown)}
				<SimplePage title={CHECK_TITLE}>
					<p>{matchStatusCopy(shown, hold).text}</p>
					<!-- With no No, say why. The status sentence already does for a withdrawn dispute. -->
					{#if !noStep && shown.viewerDecision !== 'withdraw'}
						{@const why = cannotCorrectReason(shown)}
						{#if why}<p>{why}</p>{/if}
					{/if}
					<SimpleMatchSummary match={shown} {own} />
					{@render problem()}
					<div class="grid gap-12">
						<SimpleButton
							variant="filled"
							icon={CheckIcon}
							aria-disabled={busy ? 'true' : undefined}
							onclick={confirm}
						>
							{busy === 'confirm' ? 'Confirming…' : 'Yes, the score is right'}
						</SimpleButton>
						{#if noStep}
							<SimpleButton
								icon={XIcon}
								aria-disabled={busy ? 'true' : undefined}
								onclick={whenIdle(() => openNo(own))}
							>
								No, something is wrong
							</SimpleButton>
						{/if}
					</div>
				</SimplePage>
			{/if}
		{/snippet}
	</CodeGate>
{/if}
