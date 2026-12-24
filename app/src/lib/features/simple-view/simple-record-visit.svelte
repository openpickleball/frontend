<script lang="ts">
	import { onDestroy, onMount, tick, untrack } from 'svelte';
	import ArrowRightIcon from '@lucide/svelte/icons/arrow-right';
	import CheckIcon from '@lucide/svelte/icons/check';
	import PencilIcon from '@lucide/svelte/icons/pencil';
	import SearchIcon from '@lucide/svelte/icons/search';
	import SlidersHorizontalIcon from '@lucide/svelte/icons/sliders-horizontal';
	import UserIcon from '@lucide/svelte/icons/user';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import {
		ROUTES,
		SCORE_INPUT_MAX_LENGTH,
		todayLocal,
		type GameTarget,
		type Match,
		type MatchCode,
		type MatchFormat,
		type PlayerCode,
		type ScoringType,
		type WinBy
	} from '#lib/domain/index.js';
	import { session } from '#lib/features/auth/index.js';
	import {
		INVITE_HELP,
		lookupPlayer,
		searchPlayers,
		type PlayerHit,
		type SearchFn,
		type SearchResult
	} from '#lib/features/find-players/index.js';
	import { listMyMatches } from '#lib/features/matches/index.js';
	import {
		DUPLICATE_MESSAGE,
		RecordForm,
		createDraftStore,
		isBlank,
		parseDraft,
		queueMatch,
		submitMatch,
		type DraftStore,
		type QueueFn,
		type Slot,
		type SubmitFn,
		type SubmitResult
	} from '#lib/features/record-match/index.js';
	import {
		ANSWERS_NOTE,
		NO,
		QUESTION,
		STANDING,
		YES,
		alreadyThere,
		ownScores,
		whoPlayed
	} from '#lib/features/same-teams/index.js';
	import {
		SimpleButton,
		SimpleChoices,
		SimpleError,
		SimpleGames,
		SimpleNotice,
		SimplePage,
		SimpleTextField
	} from '#lib/ui/simple/index.js';
	import {
		addDays,
		dayLabel,
		gameLines,
		longDayLabel,
		readTypedDay,
		recentDays,
		recentPlayers,
		resultLine,
		rulesLine,
		slotName,
		teamLines,
		typedText,
		whenChoice,
		whoChecks,
		withoutEmptyEnd,
		type RecentPlayer,
		type SimpleRecordStep,
		type SlotKey
	} from './simple-record.js';
	import SimplePlayerPicker from './simple-player-picker.svelte';
	import { leavingRecord } from './leaving.js';
	import { stepBack } from './step-back.js';

	type Ending = Extract<SimpleRecordStep, { step: 'sent' | 'queued' }>;

	let {
		own,
		fixing = null,
		onrecorded,
		onqueued,
		onsame,
		onended,
		submit = submitMatch,
		queue = queueMatch,
		search = searchPlayers,
		lookup = lookupPlayer,
		drafts: keptDrafts,
		recent = async () => (await listMyMatches([], 0)).items
	}: {
		own: PlayerCode;
		fixing?: { id: string; form: unknown; fields: Record<string, string[]> } | null;
		/** Each names the fixed copy its send was for, if any: the page forgets that one. */
		onrecorded: (result: SubmitResult, fixId?: string) => void;
		onqueued: (fixId?: string) => void;
		onsame: (code: MatchCode, fixId?: string) => unknown;
		/** The match is done: show its ending in place of this step. */
		onended: (to: Ending, doubles: boolean, fixId?: string) => void;
		submit?: SubmitFn;
		queue?: QueueFn;
		search?: SearchFn;
		lookup?: (code: PlayerCode) => Promise<SearchResult>;
		drafts?: DraftStore;
		/** The player's own matches, newest first, for the recent players. */
		recent?: () => Promise<Match[]>;
	} = $props();

	// One match of one player: the wrapper and the route mount this again for another.
	// svelte-ignore state_referenced_locally
	const owner = own;
	// svelte-ignore state_referenced_locally
	const drafts = keptDrafts ?? createDraftStore();
	// svelte-ignore state_referenced_locally
	const form = new RecordForm(owner, { lookup });

	// Wired as the standard form (`RecordMatchForm`) does: the kept draft, else three empty games;
	// a refused queued match to fix replaces it, with the backend's errors shown.
	const kept = drafts.read(owner);
	if (kept) form.restore(kept);
	else {
		form.addGame();
		form.addGame();
	}
	// svelte-ignore state_referenced_locally
	const fix = fixing;
	// What every send of this form is for: this owner, and this fixed copy or none. The answer is
	// handled for these, never for the address or the step that shows when it lands.
	const ownFix = fix?.id;
	// The page callbacks, told this form's fixed copy when it has one.
	const tellRecorded = (result: SubmitResult) =>
		ownFix ? onrecorded(result, ownFix) : onrecorded(result);
	const tellQueued = () => (ownFix ? onqueued(ownFix) : onqueued());
	const tellSame = (code: MatchCode) => (ownFix ? onsame(code, ownFix) : onsame(code));
	const fixDraft = fix ? parseDraft(fix.form) : null;
	if (fix && fixDraft) form.restore(fixDraft);
	if (fix) form.showServerErrors(fix.fields);
	form.lookUpNames();
	onDestroy(() => form.stopLookups());
	onDestroy(session.onLeaveSignedIn(() => form.stopLookups()));

	$effect(() => {
		const draft = form.draft;
		// A sign out just deleted what was kept, and the form can stay on screen a moment longer.
		if (session.signingOut || session.status === 'signed_out') return;
		if (isBlank(draft, todayLocal())) drafts.clear(owner);
		// Without the empty games at the end: Simple's own three rows are not games the player added,
		// and the standard form would refuse them after a switch of views.
		else drafts.write(owner, { ...draft, games: withoutEmptyEnd(draft.games) });
	});

	let destroyed = false;
	onDestroy(() => (destroyed = true));

	// When did you play?
	const opened = todayLocal();
	// A chosen day keeps its date: the form's date is written when the player chooses, never at
	// "Check the match", as the standard form does. Today is read again on each choice and on the
	// check, for the words and a typed day; the form's own rules decide a date now too old.
	let today = $state(opened);
	const seed = whenChoice(form.playedOn, opened);
	let when = $state(seed === 'today' || seed === 'yesterday' ? seed : 'another');
	// A named day is its date (`YYYY-MM-DD`), `other` is a typed day, and '' is none yet.
	let day = $state<string>(
		seed === 'today' || seed === 'yesterday' ? '' : seed === 'other' ? 'other' : form.playedOn
	);
	let typed = $state(seed === 'other' ? typedText(form.playedOn, opened) : '');
	let typedField = $state<HTMLInputElement | null>(null);

	/** Write the chosen day to the form. A typed day that can't be read leaves the date alone. */
	function applyWhen() {
		today = todayLocal();
		if (when === 'today') form.playedOn = today;
		else if (when === 'yesterday') form.playedOn = addDays(today, -1);
		else if (day === 'other') {
			const read = readTypedDay(typed, today);
			if (read.ok) form.playedOn = read.value;
		} else if (day !== '') form.playedOn = day;
	}

	/** After a new day began: the choice that names the form's date now, so its words stay true. */
	function rechoose() {
		const now = whenChoice(form.playedOn, today);
		if (now === 'today' || now === 'yesterday') {
			when = now;
			day = '';
		} else {
			when = 'another';
			day = form.playedOn;
		}
	}

	const errors = $derived(form.errors);
	const first = (...keys: string[]) => keys.map((key) => errors[key]?.[0]).find(Boolean);

	/** The date's error and where it shows: the choices, the days, or the typed day. */
	const whenError = $derived.by((): { at: 'when' | 'day' | 'typed'; text: string } | null => {
		if (form.submitted && when === 'another' && day === '') {
			return { at: 'day', text: 'Choose the day you played.' };
		}
		if (form.submitted && when === 'another' && day === 'other') {
			const read = readTypedDay(typed, today);
			if (!read.ok) return { at: 'typed', text: read.message };
		}
		const message = errors.played_on?.[0];
		if (!message) return null;
		return { at: when !== 'another' ? 'when' : day === 'other' ? 'typed' : 'day', text: message };
	});

	// Who played?
	const SLOTS: Record<SlotKey, { label: string; title: string; choose: string }> = {
		partner: {
			label: 'Your partner',
			title: 'Choose your partner',
			choose: 'Choose your partner.'
		},
		'opponent-0': {
			label: 'Other team, first player',
			title: 'Choose the first player on the other team',
			choose: 'Choose the first player on the other team.'
		},
		'opponent-1': {
			label: 'Other team, second player',
			title: 'Choose the second player on the other team',
			choose: 'Choose the second player on the other team.'
		}
	};
	const SINGLES_SLOT = {
		label: 'The other player',
		title: 'Choose the other player',
		choose: 'Choose the other player.'
	};
	const words = (key: SlotKey) =>
		!form.doubles && key === 'opponent-0' ? SINGLES_SLOT : SLOTS[key];
	const slots = $derived<SlotKey[]>(
		form.doubles ? ['partner', 'opponent-0', 'opponent-1'] : ['opponent-0']
	);
	const slotOf = (key: SlotKey): Slot =>
		key === 'partner' ? form.partner : form.opponents[key === 'opponent-0' ? 0 : 1];

	/** The slot an error key belongs to, as the form's `targetFor` reads it. */
	function slotFor(key: string): SlotKey | null {
		if (key === 'team_a.1' || key === 'team_a') return form.doubles ? 'partner' : 'opponent-0';
		const opponent = /^team_b(?:\.(\d+))?$/.exec(key);
		if (!opponent) return null;
		return Number(opponent[1] ?? 0) >= 1 && form.doubles ? 'opponent-1' : 'opponent-0';
	}

	/** Each slot's first error. An empty slot says what to do in Simple words. */
	const slotErrors = $derived.by(() => {
		const found: Partial<Record<SlotKey, string>> = {};
		for (const [key, messages] of Object.entries(errors)) {
			const slot = slotFor(key);
			if (slot && !found[slot]) found[slot] = messages[0];
		}
		for (const key of slots) {
			const slot = slotOf(key);
			if (found[key] && !slot.code && !slot.error) found[key] = words(key).choose;
		}
		return found;
	});

	let recentList = $state<RecentPlayer[] | null>(null);
	onMount(() => {
		// Read once, and only shown from the first answer, so no button moves under a finger.
		recent()
			.then((matches) => {
				if (!destroyed) recentList = recentPlayers(matches, owner);
			})
			.catch(() => {
				// No recent players: each slot offers Someone else only.
			});
	});
	const offered = (key: SlotKey) =>
		(recentList ?? []).filter(
			(hit) => !form.taken.includes(hit.code) || slotOf(key).code === hit.code
		);

	async function focusSlot(key: SlotKey) {
		await tick();
		document.getElementById(`slot-${key}-control`)?.focus();
	}

	function pickRecent(key: SlotKey, hit: RecentPlayer) {
		form.choose(slotOf(key), hit);
		void focusSlot(key);
	}

	async function change(key: SlotKey) {
		// On a Someone else entry left from before (browser Forward), an empty slot would open the
		// search at once: leave that entry first, so the player stays on the form.
		if (page.state.simpleRecord?.step === 'pick') await replace(null);
		form.remove(slotOf(key));
		await focusSlot(key);
	}

	/** A pick on the search page. Returns what is wrong, or null once the slot is filled. */
	function fill(key: SlotKey, put: (slot: Slot) => boolean): string | null {
		const slot = slotOf(key);
		if (!put(slot)) {
			const message = slot.error || 'Choose a player, or type their whole OPEN Code.';
			slot.error = '';
			slot.text = '';
			return message;
		}
		focusAfter = `slot-${key}-control`;
		goBack();
		return null;
	}

	// Rules
	const RULES_KEYS = ['format', 'game_target', 'scoring_type', 'win_by', 'score_cap'];
	const rulesError = $derived(first(...RULES_KEYS));

	// Games
	const labels = $derived(
		form.doubles ? { a: 'Your team', b: 'Other team' } : { a: 'You', b: 'The other player' }
	);

	async function addGame() {
		if (!form.addGame()) return;
		await tick();
		document.getElementById(`game-${form.games.length - 1}-a`)?.focus();
	}

	/** Keep focus in the games: the game now in this place, else the one before, else Add a game. */
	async function removeGame(index: number) {
		form.removeGame(index);
		await tick();
		const target =
			document.getElementById(`game-${index}-a`) ??
			document.getElementById(`game-${index - 1}-a`) ??
			document.getElementById('add-game');
		target?.focus();
	}

	/** Errors with no field of their own on this page, such as one about the whole match. */
	const otherError = $derived.by(() => {
		const known = (key: string) =>
			key === 'played_on' ||
			key === 'games' ||
			/^games\.\d+$/.test(key) ||
			RULES_KEYS.includes(key) ||
			slotFor(key) !== null;
		return Object.entries(errors).find(([key]) => !known(key))?.[1][0];
	});

	/** The id of the first field with an error, in page order, or null when there is none. */
	function firstError(): string | null {
		if (rulesError) return 'other-rules';
		if (whenError) {
			if (whenError.at === 'typed') return 'record-typed-day';
			const name = whenError.at === 'when' ? 'simple-when' : 'simple-day';
			return `${name}-radio`;
		}
		for (const key of slots) if (slotErrors[key]) return `slot-${key}-control`;
		if (errors.games) return 'game-0-a';
		const game = form.games.findIndex((_, index) => errors[`games.${index}`]);
		if (game >= 0) return `game-${game}-a`;
		if (otherError) return 'record-other-error';
		return null;
	}

	function focusId(id: string) {
		if (id === 'record-typed-day') return typedField?.focus();
		const radios = /^(simple-(?:when|day))-radio$/.exec(id);
		if (radios) {
			const group = document.querySelectorAll<HTMLInputElement>(`input[name="${radios[1]}"]`);
			const checked = [...group].find((input) => input.checked);
			return (checked ?? group[0])?.focus();
		}
		document.getElementById(id)?.focus();
	}

	// Steps
	const step = $derived(page.state.simpleRecord);
	// The match as it was checked, so the send step never shows another one.
	let checked = $state<string | null>(null);
	type View = 'form' | 'rules' | 'pick' | 'ask' | 'same';
	// The step a send was pressed on, kept while its answer is handled: the form's question goes
	// when the match is recorded, a moment before the ending shows. Going back still leaves it.
	let holding = $state<{ view: 'ask' | 'same'; question: RecordForm['question'] } | null>(null);
	// The question a failed Yes answered. The form forgets it on a failure, but the failure shows on
	// it, and Yes there sends again with the same earlier matches named. It goes once anything changes.
	let asked = $state<{ question: readonly Match[]; input: string } | null>(null);
	const shown = $derived(
		form.question ?? (asked && asked.input === JSON.stringify(form.input) ? asked.question : null)
	);
	const view = $derived.by((): View => {
		if (holding && step?.step === holding.view) return holding.view;
		switch (step?.step) {
			case 'rules':
				return 'rules';
			case 'pick':
				return slots.includes(step.slot) && !slotOf(step.slot).code ? 'pick' : 'form';
			case 'ask':
				// The match as checked, with no problem the form's rules or Simple's own date found since.
				return checked === JSON.stringify(form.input) && form.summary.length === 0 && !whenError
					? 'ask'
					: 'form';
			case 'same':
				return shown ? 'same' : 'form';
			default:
				return 'form';
		}
	});

	// The address keeps `?fix=` while a refused match is being fixed.
	// The address keeps this form's own `?fix=` (never one left on the page's address after an
	// ending: a shallow goto does not change `page.url`), and anything else the address had.
	function address() {
		// A local copy, read once for one goto: nothing renders from it.
		// eslint-disable-next-line svelte/prefer-svelte-reactivity
		const params = new URLSearchParams(page.url.search);
		if (ownFix) params.set('fix', ownFix);
		else params.delete('fix');
		const search = params.toString();
		return `${resolve(ROUTES.record)}${search ? `?${search}` : ''}`;
	}

	/**
	 * A shallow goto keeps the scroll position, and `SimplePage` focuses its title without
	 * scrolling, so a new step starts at the top. At once, with no motion.
	 */
	async function toTop() {
		await tick();
		window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
	}

	async function push(to: SimpleRecordStep) {
		// eslint-disable-next-line svelte/no-navigation-without-resolve -- `address()` is resolved
		await goto(address(), { shallow: true, state: { simpleRecord: to } });
		await toTop();
	}

	async function replace(to: SimpleRecordStep | null) {
		// eslint-disable-next-line svelte/no-navigation-without-resolve -- `address()` is resolved
		await goto(address(), { shallow: true, replace: true, state: to ? { simpleRecord: to } : {} });
		await toTop();
	}

	/** The page's own "go back": one step back for a pushed step, otherwise the form. */
	function goBack() {
		if (page.state.simpleRecord) stepBack();
		else void replace(null);
	}

	// Focus that waits for the form to be back on the page: a slot after a pick, or the first error.
	let focusAfter = $state<string | null>(null);
	let focusFirst = $state(false);
	$effect(() => {
		if (view !== 'form' || (!focusAfter && !focusFirst)) return;
		untrack(() => {
			const id = focusAfter;
			const toError = focusFirst;
			focusAfter = null;
			focusFirst = false;
			void tick().then(() => {
				const target = toError ? firstError() : id;
				if (target) focusId(target);
			});
		});
	});

	// A failure shows on the step showing when it lands (the form after Back, or after a failed Yes
	// took the question away), and goes once the player moves on. Other rules and Someone else have
	// no place for it: one that lands there waits, and shows once the form is back.
	let failedOn = $state<View | null>(null);
	const waits = (on: View) => on === 'rules' || on === 'pick';
	$effect(() => {
		void view;
		untrack(() => {
			if (failedOn !== view && !waits(view)) failedOn = null;
		});
	});
	let sameHeading = $state<HTMLHeadingElement | null>(null);

	async function check(event: SubmitEvent) {
		event.preventDefault();
		today = todayLocal();
		// Only a typed day is read again. A chosen day keeps its date, with its choice renamed.
		if (when === 'another' && day === 'other') applyWhen();
		else if (when !== 'another' || day !== '') rechoose();
		// A game at the end with both scores empty was not played.
		for (let last = form.games.length - 1; last > 0; last--) {
			const game = form.games[last];
			if (game.a.trim() !== '' || game.b.trim() !== '') break;
			form.removeGame(last);
		}
		form.submitted = true;
		form.refreshEarliest();
		form.commitAll();
		await tick();
		const target = firstError();
		if (target) return focusId(target);
		checked = JSON.stringify(form.input);
		await push({ step: 'ask' });
	}

	/** Send the match, or with Yes, send it again naming the earlier ones. Never twice at once. */
	async function send(again: boolean) {
		if (busy) return;
		failedOn = null;
		// The kept match's id, so the ending can follow it in the queue (frontend#936).
		let id: string | undefined;
		const keep: QueueFn = async (...match) => {
			const kept = await queue(...match);
			id = kept?.id;
			return kept;
		};
		holding = view === 'ask' || view === 'same' ? { view, question: shown } : null;
		const answered = again ? shown : null;
		const sentInput = JSON.stringify(form.input);
		// After a failed Yes the form has no question left, but still names the earlier matches.
		const result =
			again && form.question ? await form.answerAgain(submit, keep) : await form.send(submit, keep);
		// The match is kept or recorded even when the player left, or is leaving: the draft is done,
		// and the page forgets this form's fixed copy, as the standard form's `finish` does. The form
		// is spent: nothing on it sends again. The page work (the ending, a goto, focus) is skipped
		// once the player left or is leaving, so it never undoes the player's navigation.
		const gone = destroyed || leavingRecord();
		if (result === 'queued' || result) {
			spent = true;
			// A late name would write the draft again.
			form.stopLookups();
			drafts.clear(owner);
		}
		if (result === 'queued') {
			tellQueued();
			if (!gone) onended({ step: 'queued', id }, form.doubles, ownFix);
			return;
		}
		if (result) {
			tellRecorded(result);
			if (!gone) onended({ step: 'sent', code: result.match.code }, form.doubles, ownFix);
			return;
		}
		if (gone) return;
		// Not recorded: the form's own state says which step shows now. A failed Yes keeps its
		// question, unless the match changed meanwhile.
		holding = null;
		asked =
			answered && !form.question && form.failure && sentInput === JSON.stringify(form.input)
				? { question: answered, input: sentInput }
				: null;
		if (form.question) {
			if (page.state.simpleRecord?.step !== 'same') await replace({ step: 'same' });
			await tick();
			sameHeading?.focus();
			return;
		}
		if (form.failure) {
			// Once the step the answer left behind is on the page.
			await tick();
			if (destroyed || leavingRecord()) return;
			if (waits(view)) {
				failedOn = 'form';
				focusAfter = 'record-problem';
				return;
			}
			failedOn = view;
			await tick();
			document.getElementById('record-problem')?.focus();
			return;
		}
		// A 422 on fields (it has no failure of its own): back to the form, with focus on the first
		// error once it shows.
		if (form.summary.length > 0) {
			focusFirst = true;
			if (page.state.simpleRecord) stepBack();
		}
	}

	// The match was recorded or queued: this form sends nothing more. The next match is a new form.
	let spent = $state(false);
	// "No, it's the same match" was pressed: both answers wait for the page to leave.
	let leaving = $state(false);
	const busy = $derived(form.sending || leaving || spent);
	// The goto to the match did not happen (the phone's Back stopped it): the player is still here.
	$effect(() => {
		if (view !== 'same') untrack(() => (leaving = false));
	});

	/** "No, it's the same match": nothing is sent, so the draft is done too. */
	function sameMatch() {
		// The one the form's question opens, or the kept question's after a failed Yes.
		const code = form.sameMatchCode ?? shown?.[0]?.code;
		if (!code || busy) return;
		leaving = true;
		form.stopLookups();
		drafts.clear(owner);
		const going = tellSame(code);
		if (going instanceof Promise) {
			const stayed = () => {
				if (!destroyed && !leavingRecord()) leaving = false;
			};
			going.then(stayed, stayed);
		}
	}

	const busyLabel = (label: string) => (form.sending ? 'Sending…' : label);
	const whenIdle = (press: () => void) => () => {
		if (!busy) press();
	};

	const WHEN_OPTIONS = [
		{ value: 'today', label: 'Today' },
		{ value: 'yesterday', label: 'Yesterday' },
		{ value: 'another', label: 'Another day' }
	];
	// The five days before yesterday. A named day chosen before midnight that is no longer one of
	// them stays in the list, so it still shows as chosen.
	const dayOptions = $derived.by(() => {
		const days = recentDays(today).map(({ day: value, label }) => ({ value, label }));
		if (/^\d{4}-\d{2}-\d{2}$/.test(day) && !days.some((option) => option.value === day)) {
			days.push({ value: day, label: dayLabel(day) });
			days.sort((a, b) => b.value.localeCompare(a.value));
		}
		return [...days, { value: 'other', label: 'Earlier than that' }];
	});
</script>

{#snippet problem()}
	{#if form.failure && failedOn === view}
		<SimpleError
			id="record-problem"
			data-testid="record-problem"
			tabindex={-1}
			text={form.failure.kind === 'duplicate' ? DUPLICATE_MESSAGE : form.failure.message}
		/>
		{#if form.failure.kind === 'duplicate' && form.failure.matchCode}
			<SimpleButton
				icon={ArrowRightIcon}
				href={resolve('/matches/[code]', { code: form.failure.matchCode })}
			>
				See the match
			</SimpleButton>
		{/if}
	{/if}
{/snippet}

{#if view === 'rules'}
	<SimplePage title="Other rules">
		<p>Most matches use the rules already chosen. Change only what was different.</p>
		<SimpleChoices
			legend="Doubles or singles?"
			name="simple-format"
			options={[
				{ value: 'doubles', label: 'Doubles' },
				{ value: 'singles', label: 'Singles' }
			]}
			bind:value={() => form.format, (value) => (form.format = value as MatchFormat)}
			error={first('format')}
		/>
		<SimpleChoices
			legend="Games to"
			name="simple-target"
			options={[11, 15, 21].map((n) => ({ value: String(n), label: `Games to ${n}` }))}
			bind:value={
				() => String(form.gameTarget), (value) => (form.gameTarget = Number(value) as GameTarget)
			}
			error={first('game_target')}
		/>
		<SimpleChoices
			legend="Scoring"
			name="simple-scoring"
			options={[
				{ value: 'side_out', label: 'Side-out scoring' },
				{ value: 'rally', label: 'Rally scoring' }
			]}
			bind:value={() => form.scoringType, (value) => (form.scoringType = value as ScoringType)}
			error={first('scoring_type')}
		/>
		<SimpleChoices
			legend="Win by"
			name="simple-win-by"
			options={[
				{ value: '2', label: 'Win by 2' },
				{ value: '1', label: 'Win by 1' }
			]}
			bind:value={() => String(form.winBy), (value) => (form.winBy = Number(value) as WinBy)}
			error={first('win_by')}
		/>
		<SimpleTextField
			label="Score cap"
			hint="Only if games ended at a set score even without the win-by margin. Leave it empty for no cap."
			inputmode="numeric"
			autocomplete="off"
			maxlength={SCORE_INPUT_MAX_LENGTH}
			bind:value={form.scoreCap}
			error={first('score_cap')}
		/>
		<SimpleButton variant="filled" icon={CheckIcon} onclick={goBack}>Done</SimpleButton>
	</SimplePage>
{:else if view === 'pick' && step?.step === 'pick'}
	{const key = $derived(step.slot)}
	<SimplePlayerPicker
		title={words(key).title}
		exclude={form.taken}
		invite={fix ? INVITE_HELP.fixing : INVITE_HELP.record}
		{search}
		{lookup}
		onpick={(hit: PlayerHit) => fill(key, (slot) => form.choose(slot, hit))}
		onusecode={(text: string) =>
			fill(key, (slot) => {
				slot.text = text;
				return form.commit(slot);
			})}
		onback={goBack}
	/>
{:else if view === 'ask'}
	<SimplePage title="Send this match?">
		<div data-testid="record-ask">
			<SimpleNotice>
				<p class="text-muted">{longDayLabel(form.playedOn)}.</p>
				<p class="text-muted">{rulesLine(form)}</p>
				{#each teamLines(form) as line (line)}<p>{line}</p>{/each}
				<ul class="grid gap-1">
					{#each gameLines(form.games, form.doubles) as line (line)}<li>{line}</li>{/each}
				</ul>
				<p class="font-semibold">{resultLine(form.games, form.doubles)}</p>
			</SimpleNotice>
		</div>
		<p>{whoChecks(form)}</p>
		{@render problem()}
		<div class="grid gap-12">
			<SimpleButton
				variant="filled"
				icon={CheckIcon}
				aria-disabled={busy ? 'true' : undefined}
				onclick={() => void send(false)}
			>
				{busyLabel('Yes, send the match')}
			</SimpleButton>
			<SimpleButton
				icon={PencilIcon}
				aria-disabled={busy ? 'true' : undefined}
				onclick={whenIdle(goBack)}
			>
				No, change something first
			</SimpleButton>
		</div>
	</SimplePage>
{:else if view === 'same' && (shown ?? holding?.question)}
	{const earlier = $derived((shown ?? holding?.question)!)}
	<SimplePage title={QUESTION} bind:heading={sameHeading}>
		<p>{alreadyThere(earlier.length)}</p>
		{#each earlier as match (match.code)}
			<SimpleNotice>
				<p>{whoPlayed(match, owner)}</p>
				<p>Score: {ownScores(match, owner)}</p>
				<p class="text-muted">{STANDING[match.status]}</p>
			</SimpleNotice>
		{/each}
		<p>{ANSWERS_NOTE}</p>
		{@render problem()}
		<div class="grid gap-12">
			<SimpleButton
				variant="filled"
				icon={CheckIcon}
				aria-disabled={busy ? 'true' : undefined}
				onclick={() => void send(true)}
			>
				{busyLabel(YES)}
			</SimpleButton>
			<SimpleButton
				icon={ArrowRightIcon}
				aria-disabled={busy ? 'true' : undefined}
				onclick={sameMatch}
			>
				{NO}
			</SimpleButton>
		</div>
	</SimplePage>
{:else}
	<SimplePage title="Record a match">
		<p>Fill in the match. You can check it before you send it.</p>
		<div class="grid gap-4">
			<p data-testid="record-rules" class="font-semibold">{rulesLine(form)}</p>
			{#if rulesError}<SimpleError id="rules-error" text={rulesError} />{/if}
			<SimpleButton
				id="other-rules"
				icon={SlidersHorizontalIcon}
				aria-describedby={rulesError ? 'rules-error' : undefined}
				onclick={() => void push({ step: 'rules' })}
			>
				Other rules
			</SimpleButton>
		</div>
		<form novalidate class="grid gap-12" onsubmit={check}>
			<div class="grid gap-8">
				<SimpleChoices
					legend="When did you play?"
					name="simple-when"
					options={WHEN_OPTIONS}
					bind:value={
						() => when,
						(value) => {
							when = value;
							applyWhen();
						}
					}
					error={whenError?.at === 'when' ? whenError.text : undefined}
				/>
				{#if when === 'another'}
					<SimpleChoices
						legend="Which day?"
						name="simple-day"
						options={dayOptions}
						bind:value={
							() => day,
							(value) => {
								day = value;
								applyWhen();
							}
						}
						error={whenError?.at === 'day' ? whenError.text : undefined}
					/>
					{#if day === 'other'}
						<SimpleTextField
							label="Type the day"
							hint="For example December 3, or 12/3."
							autocomplete="off"
							bind:ref={typedField}
							bind:value={
								() => typed,
								(value) => {
									typed = value;
									applyWhen();
								}
							}
							error={whenError?.at === 'typed' ? whenError.text : undefined}
						/>
					{/if}
				{/if}
			</div>

			<fieldset class="grid min-w-0 gap-8">
				<legend class="mb-4 font-semibold">Who played?</legend>
				<p class="text-muted">Tap a name, or Someone else to find a player.</p>
				{#each slots as key (key)}
					{const slot = $derived(slotOf(key))}
					{const error = $derived(slotErrors[key])}
					{const errorId = $derived(error ? `slot-${key}-error` : undefined)}
					<div class="grid min-w-0 gap-4" role="group" aria-labelledby="slot-{key}-label">
						<p id="slot-{key}-label" class="font-semibold">{words(key).label}</p>
						{#if error}<SimpleError id="slot-{key}-error" text={error} />{/if}
						{#if slot.code}
							<p>{slotName(slot)}</p>
							{#if slot.notFound}
								<p class="text-muted">
									We couldn't find a player with this code. Check it with them.
								</p>
							{/if}
							<SimpleButton
								id="slot-{key}-control"
								type="button"
								icon={PencilIcon}
								aria-describedby={errorId}
								onclick={() => void change(key)}
							>
								Change this player
							</SimpleButton>
						{:else}
							{const hits = $derived(offered(key))}
							{#each hits as hit, index (hit.code)}
								<SimpleButton
									id={index === 0 ? `slot-${key}-control` : undefined}
									type="button"
									icon={UserIcon}
									aria-describedby={errorId}
									onclick={() => pickRecent(key, hit)}
								>
									{hit.name}
								</SimpleButton>
							{/each}
							<SimpleButton
								id={hits.length === 0 ? `slot-${key}-control` : undefined}
								type="button"
								icon={SearchIcon}
								aria-describedby={errorId}
								onclick={() => void push({ step: 'pick', slot: key })}
							>
								Someone else
							</SimpleButton>
						{/if}
					</div>
				{/each}
			</fieldset>

			<fieldset class="grid min-w-0 gap-8">
				<legend class="mb-4 font-semibold">What was the score?</legend>
				<p class="text-muted">
					Tap + 1 point or − 1 point, or type the number. Leave a game empty if you did not play it.
				</p>
				{#if errors.games}<SimpleError id="games-error" text={errors.games[0]} />{/if}
				<SimpleGames
					bind:games={form.games}
					{labels}
					errorOf={(index) => errors[`games.${index}`]?.[0]}
					maxlength={SCORE_INPUT_MAX_LENGTH}
					canAdd={form.canAddGame}
					canRemove={form.canRemoveGame}
					onadd={addGame}
					onremove={removeGame}
				/>
			</fieldset>

			{#if otherError}
				<SimpleError id="record-other-error" tabindex={-1} text={otherError} />
			{/if}
			{@render problem()}
			<SimpleButton type="submit" variant="filled" icon={CheckIcon}>Check the match</SimpleButton>
		</form>
	</SimplePage>
{/if}
