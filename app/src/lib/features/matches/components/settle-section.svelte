<script lang="ts">
	import { tick } from 'svelte';
	import { toast } from 'svelte-sonner';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { ROUTES, type Match, type MatchCode } from '#lib/domain/index.js';
	import { Button } from '#lib/ui/button/index.js';
	import { Section } from '#lib/ui/section/index.js';
	import {
		CONFIRMED_TOAST,
		CONFIRM_OR_VOID,
		CORRECT_SCORE,
		KEEP_OR_RESTORE,
		RECORD_RIGHT_RESULT,
		SETTLE_TEXT,
		SETTLE_TITLE,
		SETTLE_VOID_TEXT,
		VOIDED_TOAST,
		VOID_SETTLED_TOAST,
		type SettleOutcome,
		type SettleProblem
	} from '../settle.js';
	import { toastStanding } from '../settle-toast.js';
	import SettleDialog from './settle-dialog.svelte';

	/**
	 * The match page's "Settle this dispute" section, for a member of the Event's organizer whose
	 * disputes list, or its list of disputed voids, has the match. It never names the organizer. A
	 * settled match leaves its list, and a member who did not play can't read it then, unless it is
	 * held (the holds list has it), so a settle goes to the organizer area.
	 * Display only: the backend decides who may settle.
	 */
	let {
		code,
		voided = false,
		onconflict
	}: {
		/** The match to settle. */
		code: MatchCode;
		/** The match is voided, and the dispute is of its void. */
		voided?: boolean;
		/** A settle got 409: the match is no longer disputed, so the page reads it again. */
		onconflict: () => void;
	} = $props();

	const STATE_ID = 'settle-state';

	let open = $state(false);
	/** Why the controls are gone: the backend refused this member (404). */
	let refused = $state<string | null>(null);

	async function settled(match: Match, outcome: SettleOutcome) {
		// A confirmed match can be on hold. The page leaves without waiting to find out.
		if (outcome === 'confirmed') void toastStanding(match.code, CONFIRMED_TOAST);
		else if (outcome === 'voided') toast(VOIDED_TOAST);
		else toast(VOID_SETTLED_TOAST[outcome]);
		await goto(resolve(ROUTES.organizer));
	}

	function onrefused(problem: SettleProblem) {
		if (problem.kind === 'conflict') onconflict();
		else refused = problem.text;
	}

	async function focusState() {
		await tick();
		document.getElementById(STATE_ID)?.focus();
	}
</script>

<Section title={SETTLE_TITLE}>
	{#if refused}
		<p id={STATE_ID} tabindex="-1" class="max-w-md text-muted outline-none">{refused}</p>
	{:else}
		<div class="grid justify-items-start gap-4">
			<p class="max-w-md text-muted">{voided ? SETTLE_VOID_TEXT : SETTLE_TEXT}</p>
			<div class="flex flex-wrap gap-3">
				<Button variant="outline" onclick={() => (open = true)}>
					{voided ? KEEP_OR_RESTORE : CONFIRM_OR_VOID}
				</Button>
				<Button variant="outline" href={resolve('/matches/[code]/settle', { code })}>
					{voided ? RECORD_RIGHT_RESULT : CORRECT_SCORE}
				</Button>
			</div>
		</div>
	{/if}
	<!-- Outside the branch above, so it can still hand focus over once a refusal took the buttons. -->
	<SettleDialog bind:open {code} {voided} onsettled={settled} {onrefused} onclosed={focusState} />
</Section>
