<script lang="ts">
	import { myCode } from '#lib/features/players/index.js';
	import { matchesAddress } from '../list-address.js';
	import { onDestroy, tick, untrack } from 'svelte';
	import { toast } from 'svelte-sonner';
	import { Trail } from '#lib/ui/breadcrumb/index.js';
	import CircleAlertIcon from '@lucide/svelte/icons/circle-alert';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { ROUTES, parseMatchCode, type Match, type PlayerCode } from '#lib/domain/index.js';
	import { failedOnHold, session } from '#lib/features/auth/index.js';
	import {
		AGREEMENTS_REQUIRED_MESSAGE,
		failureAdvice,
		isAppError,
		toAppError,
		type AppErrorKind
	} from '#lib/api/index.js';
	import {
		RecordMatchForm,
		correctDisputedMatch,
		correctDisputedVoid,
		correctionDraft
	} from '#lib/features/record-match/index.js';
	import { Alert, AlertAction, AlertDescription, AlertTitle } from '#lib/ui/alert/index.js';
	import { Button } from '#lib/ui/button/index.js';
	import { LoadingState } from '#lib/ui/loading-state/index.js';
	import { matchCache } from '../cache.svelte.js';
	import { formatLongDate, formatName } from '../format.js';
	import { findMatchToSettle } from '../find-to-settle.js';
	import { mayListOrganizerDisputes } from '../services.js';
	import {
		BACK_TO_DISPUTES,
		CORRECTED_TOAST,
		CORRECT_SCORE,
		CORRECT_TEXT,
		CORRECT_VOID_TEXT,
		NOT_OPEN_TO_SETTLE,
		NO_LONGER_DISPUTED,
		HIDDEN_PLAYER_NOTE,
		RECORD_RIGHT_RESULT,
		SETTLE_NEEDS_TWO_FACTOR,
		TWO_FACTOR_LINK,
		VOID_CORRECTED_TOAST,
		VOID_NO_LONGER_DISPUTED,
		VOID_HIDDEN_PLAYER_NOTE
	} from '../settle.js';
	import { toastStanding } from '../settle-toast.js';

	/**
	 * The organizer's correction page, `/matches/{code}/settle`. The match comes from the
	 * organizer's two lists only (its disputes, and its disputed voids): `GET matches/{code}` gives
	 * players only, and a member who plays in the match can't settle it. A voided match is one whose
	 * void is disputed, and the page then records the right result. The form is the record-match form in its `settling` mode,
	 * anchored on the first team's first player. Display only: the backend decides who may settle.
	 */
	let {
		code: raw,
		settle
	}: {
		/** The match code from the address, as typed. */
		code: string;
		/** The service that sends the correction. Tests pass a stand-in. */
		settle?: typeof correctDisputedMatch;
	} = $props();

	const parsed = $derived(parseMatchCode(raw));
	const code = $derived(parsed.ok ? parsed.value : null);

	type State =
		| { kind: 'loading' }
		| { kind: 'done'; match: Match }
		| { kind: 'missing' }
		| { kind: 'gone'; voided: boolean }
		| { kind: 'two-factor' }
		| { kind: 'error'; error: AppErrorKind };
	let view = $state<State>({ kind: 'loading' });
	// The cached copy says it while the page loads, so the title doesn't change under the member. Once
	// the dispute is over the match is gone from the cache, and the view says what it was about.
	const voided = $derived.by(() => {
		if (view.kind === 'gone') return view.voided;
		const match = view.kind === 'done' ? view.match : code ? matchCache.get(code) : undefined;
		return match?.status === 'voided';
	});
	const title = $derived(voided ? RECORD_RIGHT_RESULT : CORRECT_SCORE);
	let run = 0;
	let destroyed = false;
	onDestroy(() => {
		run++;
		destroyed = true;
	});

	async function load(): Promise<void> {
		const current = code;
		if (!current) {
			view = { kind: 'missing' };
			return;
		}
		const token = ++run;
		// Without two-factor the backend lists nothing and refuses to settle: say what would help.
		if (session.isOrganizer && session.mfaEnrolled === false) {
			view = { kind: 'two-factor' };
			return;
		}
		view = { kind: 'loading' };
		try {
			const match = await findMatchToSettle(current);
			if (token === run) view = match ? { kind: 'done', match } : { kind: 'missing' };
		} catch (cause) {
			if (token === run) view = { kind: 'error', error: toAppError(cause).kind };
		}
	}

	// The memberships may not be known yet when the page opens from an address. Wait for them, and
	// read again when they change whether the account may list disputes. Not while the form shows
	// this match: a correction's 404 reads the memberships again, and its message and what was
	// entered must stay (criterion 9).
	const known = $derived(session.organizers !== null);
	const mayList = $derived(mayListOrganizerDisputes());
	$effect(() => {
		void [code, mayList];
		if (!known) {
			run++;
			view = { kind: 'loading' };
			return;
		}
		untrack(() => {
			if (view.kind === 'done' && view.match.code === code) return;
			void load();
		});
	});

	// Who sent the last correction, so `corrected` can tell the answer is still this account's.
	let correctionBy: string | null = null;

	/**
	 * Send the correction, and keep what its answer says even when it lands after the member left
	 * the page: the disputed match is voided (or, on a 409, no longer disputed), so its cached copy
	 * goes, and the correction is kept and announced. Not when another account is signed in by
	 * then: the answer is not that account's to cache or announce, so it is only returned.
	 */
	const sendCorrection: typeof correctDisputedMatch = async (target, input, reason, options) => {
		const sentBy = session.email;
		correctionBy = sentBy;
		const sameAccount = () => session.email === sentBy;
		// Read now: the member may be on another match when the answer comes.
		const ofVoid = voided;
		const service = settle ?? (ofVoid ? correctDisputedVoid : correctDisputedMatch);
		try {
			const result = await service(target, input, reason, options);
			if (!sameAccount()) return result;
			matchCache.forget(target);
			matchCache.remember(result.match);
			// The correction can be on hold. The page leaves without waiting to find out.
			if (ofVoid) toast(VOID_CORRECTED_TOAST);
			else void toastStanding(result.match.code, CORRECTED_TOAST);
			return result;
		} catch (cause) {
			if (sameAccount() && isAppError(cause) && cause.kind === 'conflict') {
				matchCache.forget(target);
			}
			throw cause;
		}
	};

	async function corrected() {
		// The member did not play, so neither match is theirs to open once the dispute is settled.
		// After the member left, the answer moves them nowhere.
		if (destroyed || session.email !== correctionBy) return;
		await goto(resolve(ROUTES.organizer));
	}

	/** A 409: read the list again. When the match is gone from it, say why. */
	async function refused(kind: 'conflict' | 'organizer') {
		if (kind !== 'conflict' || !code) return;
		const ofVoid = voided;
		// No longer disputed, so the cached copy is out of date whatever the list says now.
		matchCache.forget(code);
		const token = ++run;
		let match: Match | null;
		try {
			match = await findMatchToSettle(code);
		} catch {
			// The form already says the match is no longer disputed.
			return;
		}
		if (token !== run || match) return;
		view = { kind: 'gone', voided: ofVoid };
		await tick();
		document.getElementById('settle-gone')?.focus();
	}

	/** The first team's first player anchors the form. Null when a player is hidden. */
	function anchorOf(match: Match): { code: PlayerCode; name: string } | null {
		const first = match.teamA.players[0];
		return first?.code ? { code: first.code, name: first.displayName } : null;
	}
</script>

<svelte:head>
	<title
		>{code ? `Settle match ${code} · OPEN Pickleball` : 'Settle a match · OPEN Pickleball'}</title
	>
</svelte:head>

{#if code}
	<Trail
		items={[
			{ label: 'Home', href: resolve(ROUTES.home) },
			{ label: 'Matches', href: matchesAddress(myCode.code) },
			{ label: 'Match', href: resolve('/matches/[code]', { code }) },
			{ label: title }
		]}
	/>
{/if}

<div class="pt-4">
	<h1 class="page-title">{title}</h1>
</div>

{#if view.kind === 'loading'}
	<LoadingState label="Loading the match…" variant="page" />
{:else if view.kind === 'missing' || view.kind === 'gone'}
	<section class="mt-8 grid justify-items-start gap-4">
		<p id="settle-gone" tabindex="-1" class="max-w-md text-muted outline-none">
			{#if view.kind === 'gone'}
				{view.voided ? VOID_NO_LONGER_DISPUTED : NO_LONGER_DISPUTED}
			{:else}
				{NOT_OPEN_TO_SETTLE}
			{/if}
		</p>
		<Button href={resolve(ROUTES.organizer)} variant="outline">{BACK_TO_DISPUTES}</Button>
	</section>
{:else if view.kind === 'two-factor'}
	<section class="mt-8 grid justify-items-start gap-4">
		<p class="max-w-md text-muted">{SETTLE_NEEDS_TWO_FACTOR}</p>
		<Button href={resolve(ROUTES.twoFactor)} variant="outline">{TWO_FACTOR_LINK}</Button>
	</section>
{:else if view.kind === 'error'}
	<div class="mt-8">
		<Alert variant="destructive">
			<CircleAlertIcon aria-hidden="true" />
			<AlertTitle>This match didn't load.</AlertTitle>
			<AlertDescription>
				{failedOnHold(view.error) ? AGREEMENTS_REQUIRED_MESSAGE : failureAdvice(view.error)}
			</AlertDescription>
			<AlertAction>
				<Button variant="outline" size="sm" onclick={load}>Try again</Button>
			</AlertAction>
		</Alert>
	</div>
{:else}
	{const match = $derived(view.match)}
	{const anchor = $derived(anchorOf(match))}
	{const draft = $derived(anchor ? correctionDraft(match, anchor.code) : null)}
	<p class="label mt-4">{formatName(match.format)} · {formatLongDate(match.playedOn)}</p>
	{#if anchor && draft}
		<p class="mt-4 max-w-md text-muted">
			{voided ? CORRECT_VOID_TEXT : CORRECT_TEXT}
		</p>
		<div class="max-w-2xl">
			{#key match.code}
				<RecordMatchForm
					own={anchor.code}
					settling={{ code: match.code, draft, name: anchor.name, voided }}
					onrecorded={corrected}
					onrefused={refused}
					settle={sendCorrection}
				/>
			{/key}
		</div>
	{:else}
		<section class="mt-8 grid justify-items-start gap-4" data-testid="cannot-settle">
			<p class="max-w-md text-muted">
				{voided ? VOID_HIDDEN_PLAYER_NOTE : HIDDEN_PLAYER_NOTE}
			</p>
			<Button href={resolve('/matches/[code]', { code: match.code })} variant="outline">
				See the match
			</Button>
		</section>
	{/if}
{/if}
