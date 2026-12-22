<script lang="ts">
	import type { Match, MatchCode } from '#lib/domain/index.js';
	import { VOID_DIALOG_TITLE, VOID_MEANS, VOID_SUBMIT } from '../event-match-copy.js';
	import { changeProblem, type ChangeProblem } from '../event-match-problem.js';
	import { voidEventMatch } from '../services.js';
	import ReasonDialog from './reason-dialog.svelte';

	/** Voids a match of an Event. `ReasonDialog` says when each callback runs. */
	let {
		open = $bindable(false),
		code,
		onvoided,
		onrefused,
		onclosed
	}: {
		open?: boolean;
		code: MatchCode;
		onvoided: (match: Match) => void;
		onrefused: (problem: ChangeProblem) => void;
		onclosed: () => void;
	} = $props();
</script>

<ReasonDialog
	bind:open
	title={VOID_DIALOG_TITLE}
	means={VOID_MEANS}
	submitLabel={VOID_SUBMIT}
	send={(reason) => voidEventMatch(code, reason)}
	problemOf={(cause) => changeProblem(cause, 'change')}
	ondone={onvoided}
	{onrefused}
	{onclosed}
/>
